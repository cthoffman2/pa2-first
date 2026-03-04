using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/bookings")]
[Authorize]
public class BookingsController(AppDbContext db) : ControllerBase
{
    private int GetUserId()
    {
        var userIdStr = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
                        User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(userIdStr, out var id) ? id : 0;
    }

    private string GetUserRole()
    {
        return User.FindFirstValue(ClaimTypes.Role) ??
               User.FindFirstValue("role") ??
               string.Empty;
    }

    [HttpGet("my-bookings")]
    public async Task<IActionResult> GetMyBookings()
    {
        var userId = GetUserId();
        var role = GetUserRole();
        if (role != "pet_owner")
            return StatusCode(403, new { error = "Only pet owners can view bookings" });

        var bookings = await db.TrainingSessions
            .Where(ts => ts.OwnerId == userId && ts.PetId != null)
            .OrderBy(ts => ts.SessionDate)
            .Join(db.Users, ts => ts.TrainerId, u => u.Id, (ts, trainer) => new { ts, trainer_name = trainer.Name })
            .Join(db.Pets, t => t.ts.PetId, p => p.Id, (t, pet) => new { t.ts, t.trainer_name, pet_name = pet.Name, pet_species = pet.Species, pet_animal_type = pet.AnimalType })
            .ToListAsync();

        var bookingIds = bookings.Select(b => b.ts.Id).ToList();
        var reviews = await db.Reviews
            .Where(r => bookingIds.Contains(r.BookingId))
            .ToListAsync();

        var result = bookings.Select(b =>
        {
            var review = reviews.FirstOrDefault(r => r.BookingId == b.ts.Id);
            return new
            {
                id = b.ts.Id,
                trainer_id = b.ts.TrainerId,
                pet_id = b.ts.PetId,
                owner_id = b.ts.OwnerId,
                session_type = b.ts.SessionType ?? "individual",
                session_date = b.ts.SessionDate,
                duration_minutes = b.ts.DurationMinutes,
                status = b.ts.Status,
                notes = b.ts.Notes,
                price = b.ts.Price,
                is_cancelled = b.ts.IsCancelled,
                cancellation_reason = b.ts.CancellationReason,
                trainer_name = b.trainer_name,
                pet_name = b.pet_name,
                species = b.pet_species,
                animal_type = b.pet_animal_type ?? b.pet_species,
                has_review = review != null,
                review
            };
        }).ToList();

        return Ok(result);
    }

    public class BookingCreateDto
    {
        public int Session_Id { get; set; }
        public int Pet_Id { get; set; }
        public string? Notes { get; set; }
    }

    [HttpPost]
    public async Task<IActionResult> CreateBooking([FromBody] BookingCreateDto dto)
    {
        var userId = GetUserId();
        var role = GetUserRole();
        if (role != "pet_owner")
            return StatusCode(403, new { error = "Only pet owners can book sessions" });

        var existing = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == dto.Session_Id);
        if (existing == null)
            return NotFound(new { error = "Session not found" });

        if (existing.IsCancelled == true || existing.Status == "cancelled")
            return BadRequest(new { error = "Cannot book cancelled session" });

        var current = existing.CurrentParticipants ?? 0;
        var capacity = existing.Capacity ?? 1;
        if (current >= capacity)
            return BadRequest(new { error = "Session is full" });

        var pet = await db.Pets.FirstOrDefaultAsync(p => p.Id == dto.Pet_Id);
        if (pet == null || pet.OwnerId != userId)
            return StatusCode(403, new { error = "Pet not found or does not belong to you" });

        var petType = (pet.AnimalType ?? pet.Species ?? string.Empty).Trim().ToLowerInvariant();
        if (!string.IsNullOrWhiteSpace(existing.AllowedAnimalTypes))
        {
            var allowed = (existing.AllowedAnimalTypes ?? string.Empty)
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(s => s.ToLowerInvariant())
                .ToList();
            if (allowed.Count > 0 && !allowed.Contains(petType))
                return BadRequest(new { error = "This session is not open to your pet's animal type" });
        }

        var allowedBreeds = (existing.AllowedBreeds ?? "All").Trim();
        if (!string.Equals(allowedBreeds, "all", StringComparison.OrdinalIgnoreCase))
        {
            var breeds = allowedBreeds
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(b => b.ToLowerInvariant())
                .ToList();
            var petBreed = (pet.Breed ?? string.Empty).ToLowerInvariant();
            if (!breeds.Any(b => petBreed == b || petBreed.Contains(b)))
                return BadRequest(new { error = "This session does not allow your pet's breed" });
        }

        if (existing.SpayNeuterRequired == true && (petType == "dog" || petType == "cat"))
        {
            if (!pet.IsNeutered && !pet.IsSpayed)
                return BadRequest(new { error = "This session requires the pet to be spayed or neutered" });
        }

        // Does user already have booking for this slot?
        var userBookingsForSession = await db.TrainingSessions
            .Where(ts =>
                ts.OwnerId == userId &&
                (
                    ts.Id == dto.Session_Id ||
                    (ts.SessionType == "class" &&
                     ts.TrainerId == existing.TrainerId &&
                     ts.SessionDate == existing.SessionDate)
                ) &&
                (ts.IsCancelled == null || ts.IsCancelled == false) &&
                ts.Status != "cancelled")
            .Select(ts => new { ts.Id, ts.PetId })
            .ToListAsync();

        if (userBookingsForSession.Count > 0)
        {
            var petBooked = userBookingsForSession.Any(b => b.PetId == dto.Pet_Id);
            if (petBooked)
                return BadRequest(new { error = "This pet is already booked for this session" });

            if (!string.Equals(existing.SessionType, "class", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { error = "You already have a booking for this session" });
        }

        TrainingSession bookedSession;

        if (existing.PetId == null)
        {
            // Fill empty slot
            existing.PetId = dto.Pet_Id;
            existing.OwnerId = userId;
            existing.Notes = dto.Notes ?? existing.Notes;
            existing.Status ??= "scheduled";
            existing.CurrentParticipants = (existing.CurrentParticipants ?? 0) + 1;
            bookedSession = existing;
        }
        else
        {
            if (!string.Equals(existing.SessionType, "class", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { error = "This individual session is already booked" });

            var newSession = new TrainingSession
            {
                PetId = dto.Pet_Id,
                TrainerId = existing.TrainerId,
                OwnerId = userId,
                SessionDate = existing.SessionDate,
                DurationMinutes = existing.DurationMinutes,
                Notes = dto.Notes,
                MinParticipants = existing.MinParticipants,
                SessionType = "class",
                Capacity = existing.Capacity,
                Price = existing.Price,
                Status = "scheduled",
                IsCancelled = false,
                CurrentParticipants = 1,
                AllowedAnimalTypes = existing.AllowedAnimalTypes,
                AllowedBreeds = existing.AllowedBreeds,
                SpayNeuterRequired = existing.SpayNeuterRequired,
                PlatformFeePercent = existing.PlatformFeePercent ?? 3m,
                CreatedAt = DateTime.UtcNow
            };

            db.TrainingSessions.Add(newSession);
            existing.CurrentParticipants = (existing.CurrentParticipants ?? 0) + 1;
            bookedSession = newSession;
        }

        var totalAmount = bookedSession.Price ?? 0m;
        var feePercent = bookedSession.PlatformFeePercent ?? 3m;
        var platformFee = Math.Round(totalAmount * (feePercent / 100m), 2);
        var trainerEarnings = Math.Round(totalAmount - platformFee, 2);

        var payment = new Payment
        {
            BookingId = bookedSession.Id,
            TrainerId = bookedSession.TrainerId,
            TotalAmount = totalAmount,
            PlatformFee = platformFee,
            TrainerEarnings = trainerEarnings,
            Status = "pending",
            CreatedAt = DateTime.UtcNow
        };

        db.Payments.Add(payment);
        await db.SaveChangesAsync();

        return StatusCode(201, bookedSession);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> CancelBooking(int id)
    {
        var session = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == id);
        if (session == null) return NotFound(new { error = "Session not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && session.OwnerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        // Find original slot for class sessions
        var slotToUpdateId = session.Id;
        if (string.Equals(session.SessionType, "class", StringComparison.OrdinalIgnoreCase))
        {
            var originalSlot = await db.TrainingSessions
                .Where(ts => ts.TrainerId == session.TrainerId &&
                             ts.SessionDate == session.SessionDate)
                .OrderBy(ts => ts.Id)
                .FirstOrDefaultAsync();
            if (originalSlot != null)
                slotToUpdateId = originalSlot.Id;
        }

        var payments = await db.Payments
            .Where(p => p.BookingId == session.Id && p.Status == "pending")
            .ToListAsync();
        foreach (var p in payments)
        {
            p.Status = "cancelled";
        }

        var slot = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == slotToUpdateId);
        if (slot != null)
        {
            slot.CurrentParticipants = Math.Max(0, (slot.CurrentParticipants ?? 0) - 1);
        }

        var isOriginalSlot = slotToUpdateId == session.Id;

        if (isOriginalSlot)
        {
            // Cancelling the trainer's original slot
            if (session.PetId == null)
            {
                // Empty slot being cancelled by trainer/admin: fully cancel it
                session.Status = "cancelled";
                session.IsCancelled = true;
            }
            else
            {
                // Booking on the original individual slot being cancelled by pet owner:
                // re-open the slot for future bookings if it's still upcoming and not trainer-cancelled
                session.PetId = null;
                session.OwnerId = null;

                var now = DateTime.UtcNow;
                if (session.SessionDate > now && session.IsCancelled != true && session.Status != "cancelled")
                {
                    session.Status = "scheduled";
                    session.IsCancelled = false;
                }
            }
        }
        else
        {
            // For class bookings, remove the child booking row and keep the original slot
            db.TrainingSessions.Remove(session);
        }

        await db.SaveChangesAsync();

        return Ok(new { message = "Booking cancelled successfully" });
    }
}

