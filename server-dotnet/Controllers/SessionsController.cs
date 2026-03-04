using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/sessions")]
[Authorize]
public class SessionsController(AppDbContext db) : ControllerBase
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

    [HttpPost("run-auto-cancel")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> RunAutoCancel()
    {
        // Simple approximation: cancel past sessions below min_participants
        var now = DateTime.UtcNow;

        var sessions = await db.TrainingSessions
            .Where(ts => ts.SessionDate < now &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .ToListAsync();

        var cancelledIds = new List<int>();

        foreach (var s in sessions)
        {
            var min = s.MinParticipants ?? 1;
            var current = s.CurrentParticipants ?? 0;
            if (current < min)
            {
                s.Status = "cancelled";
                s.IsCancelled = true;
                s.CancellationReason ??= "Below minimum enrollment";
                s.CurrentParticipants = 0;
                cancelledIds.Add(s.Id);
            }
        }

        if (cancelledIds.Count > 0)
        {
            var payments = await db.Payments
                .Where(p => cancelledIds.Contains(p.BookingId) && p.Status == "pending")
                .ToListAsync();
            foreach (var p in payments)
            {
                p.Status = "cancelled";
            }
        }

        await db.SaveChangesAsync();

        return Ok(new
        {
            message = $"Auto-cancel check complete. {cancelledIds.Count} session(s) cancelled.",
            cancelledIds,
            count = cancelledIds.Count
        });
    }

    [HttpGet("my-sessions")]
    [Authorize(Roles = "trainer")]
    public async Task<IActionResult> GetMySessions()
    {
        var userId = GetUserId();

        var sessions = await db.TrainingSessions
            .Where(ts => ts.TrainerId == userId)
            .OrderByDescending(ts => ts.SessionDate)
            .Select(ts => new
            {
                ts.Id,
                ts.PetId,
                ts.TrainerId,
                ts.OwnerId,
                ts.SessionDate,
                ts.DurationMinutes,
                ts.Status,
                ts.Notes,
                ts.MinParticipants,
                ts.CurrentParticipants,
                ts.IsCancelled,
                ts.SessionType,
                ts.Capacity,
                ts.Price,
                ts.AllowedAnimalTypes,
                ts.AllowedBreeds,
                ts.SpayNeuterRequired,
                ts.PlatformFeePercent,
                ts.CancellationReason,
                ts.CreatedAt,
                ts.StartDate,
                ts.EndDate,
                ts.WeeksDuration,
                ts.SessionsPerWeek,
                ts.RecurringSchedule,
                // Count reviews tied directly to this booking row
                review_count = db.Reviews.Count(r =>
                    r.BookingId == ts.Id &&
                    (r.IsFlagged == null || r.IsFlagged == false))
            })
            .ToListAsync();

        return Ok(sessions);
    }

    [HttpGet]
    public async Task<IActionResult> GetSessions()
    {
        var userId = GetUserId();
        var role = GetUserRole();
        var now = DateTime.UtcNow;

        if (role == "pet_owner")
        {
            // Available sessions to book, including trainer name for the UI.
            // For class sessions, ensure we show ONE card per class occurrence
            // (per trainer + datetime) rather than a card for every booking row.
            // Show all non-cancelled "slot" rows; booking eligibility (date, capacity, requirements)
            // is enforced by frontend logic.
            var baseQuery = db.TrainingSessions
                .Where(ts =>
                    (ts.IsCancelled == null || ts.IsCancelled == false) &&
                    ts.Status != "cancelled");

            var joined = await baseQuery
                .Join(db.Users,
                      ts => ts.TrainerId,
                      u => u.Id,
                      (ts, u) => new { ts, trainer_name = u.Name })
                .ToListAsync();

            // Collapse class bookings so we only surface the "slot" row
            // for each trainer+datetime; individual and recurring_package are one card per row.
            var distinctSlots = joined
                .GroupBy(x =>
                    string.Equals(x.ts.SessionType, "class", StringComparison.OrdinalIgnoreCase)
                        ? $"class-{x.ts.TrainerId}-{x.ts.SessionDate:O}"
                        : $"slot-{x.ts.Id}")
                .Select(g =>
                {
                    var first = g.OrderBy(x => x.ts.Id).First();
                    return first;
                })
                // After collapsing, enforce capacity/availability rules
                .Where(x =>
                    x.ts.PetId == null ||
                    (x.ts.SessionType == "class" &&
                     (x.ts.Capacity == null ||
                      (x.ts.CurrentParticipants ?? 0) < x.ts.Capacity)))
                .OrderBy(x => x.ts.SessionDate)
                .Select(x => new
                {
                    x.ts.Id,
                    x.ts.PetId,
                    x.ts.TrainerId,
                    x.ts.OwnerId,
                    x.ts.SessionDate,
                    x.ts.DurationMinutes,
                    x.ts.Status,
                    x.ts.Notes,
                    x.ts.MinParticipants,
                    x.ts.CurrentParticipants,
                    x.ts.IsCancelled,
                    x.ts.SessionType,
                    x.ts.Capacity,
                    x.ts.Price,
                    x.ts.AllowedAnimalTypes,
                    x.ts.AllowedBreeds,
                    x.ts.SpayNeuterRequired,
                    x.ts.PlatformFeePercent,
                    x.ts.CancellationReason,
                    x.ts.CreatedAt,
                    x.ts.StartDate,
                    x.ts.EndDate,
                    x.ts.WeeksDuration,
                    x.ts.SessionsPerWeek,
                    x.ts.RecurringSchedule,
                    trainer_name = x.trainer_name
                })
                .ToList();

            return Ok(distinctSlots);
        }
        else if (role == "trainer")
        {
            var sessions = await db.TrainingSessions
                .Where(ts => ts.TrainerId == userId)
                .OrderByDescending(ts => ts.SessionDate)
                .ToListAsync();
            return Ok(sessions);
        }
        else
        {
            var sessions = await db.TrainingSessions
                .OrderByDescending(ts => ts.SessionDate)
                .ToListAsync();
            return Ok(sessions);
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetSession(int id)
    {
        var session = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == id);
        if (session == null) return NotFound(new { error = "Session not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && session.OwnerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        if (role == "trainer" && session.TrainerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        return Ok(session);
    }

    public class SessionDto
    {
        public int? Pet_Id { get; set; }
        public int? Trainer_Id { get; set; }
        public int? Owner_Id { get; set; }
        public DateTime Session_Date { get; set; }
        public int? Duration_Minutes { get; set; }
        public string? Notes { get; set; }
        public int? Min_Participants { get; set; }
        public string? Session_Type { get; set; }
        public int? Capacity { get; set; }
        public decimal? Price { get; set; }
        public string? Allowed_Animal_Types { get; set; }
        public string? Allowed_Breeds { get; set; }
        public bool? Spay_Neuter_Required { get; set; }
        public string? Status { get; set; }
        public string? Cancellation_Reason { get; set; }
        // Explicit names so request JSON binds reliably (client sends snake_case)
        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }
        [JsonPropertyName("weeks_duration")]
        public int? WeeksDuration { get; set; }
        [JsonPropertyName("sessions_per_week")]
        public int? SessionsPerWeek { get; set; }
        [JsonPropertyName("recurring_schedule")]
        public string? RecurringSchedule { get; set; }
    }

    [HttpPost]
    public async Task<IActionResult> CreateSession([FromBody] SessionDto dto)
    {
        var userId = GetUserId();
        var role = GetUserRole();
        if (!dto.Price.HasValue)
            return BadRequest(new { error = "Session price is required" });
        if (dto.Price is < 30m)
            return BadRequest(new { error = "Session price must be at least $30" });

        var sessionType = (dto.Session_Type ?? "individual").Trim();
        if (string.Equals(sessionType, "recurring_package", StringComparison.OrdinalIgnoreCase))
        {
            if (!dto.StartDate.HasValue)
                return BadRequest(new { error = "Start date is required for recurring package" });
            if (!dto.WeeksDuration.HasValue || dto.WeeksDuration.Value < 1 || dto.WeeksDuration.Value > 52)
                return BadRequest(new { error = "Weeks duration (1–52) is required for recurring package" });
        }

        // Trainer or admin creating an empty slot
        if (role == "trainer" || (role == "admin" && dto.Trainer_Id.HasValue && !dto.Pet_Id.HasValue))
        {
            var trainerId = role == "trainer" ? userId : dto.Trainer_Id!.Value;
            var allowedTypes = dto.Allowed_Animal_Types;

            DateTime? endDate = null;
            if (string.Equals(sessionType, "recurring_package", StringComparison.OrdinalIgnoreCase) && dto.StartDate.HasValue && dto.WeeksDuration.HasValue)
                endDate = dto.StartDate.Value.AddDays(7 * dto.WeeksDuration.Value);

            var slot = new TrainingSession
            {
                TrainerId = trainerId,
                SessionDate = (sessionType == "recurring_package" && dto.StartDate.HasValue) ? dto.StartDate.Value : dto.Session_Date,
                DurationMinutes = dto.Duration_Minutes ?? 60,
                SessionType = sessionType,
                Capacity = dto.Capacity ?? 1,
                MinParticipants = dto.Min_Participants ?? 1,
                Price = dto.Price,
                Notes = dto.Notes,
                AllowedAnimalTypes = allowedTypes,
                AllowedBreeds = string.IsNullOrWhiteSpace(dto.Allowed_Breeds) ? "All" : dto.Allowed_Breeds,
                SpayNeuterRequired = dto.Spay_Neuter_Required ?? false,
                CurrentParticipants = 0,
                Status = "scheduled",
                IsCancelled = false,
                PlatformFeePercent = 3m,
                CreatedAt = DateTime.UtcNow,
                StartDate = dto.StartDate,
                EndDate = endDate,
                WeeksDuration = dto.WeeksDuration,
                SessionsPerWeek = dto.SessionsPerWeek,
                RecurringSchedule = dto.RecurringSchedule
            };

            db.TrainingSessions.Add(slot);
            await db.SaveChangesAsync();
            return StatusCode(201, slot);
        }

        // Pet owner booking a session
        var ownerId = role == "pet_owner" ? userId : dto.Owner_Id;
        if (ownerId is null or <= 0)
            return BadRequest(new { error = "Owner ID required" });
        if (!dto.Pet_Id.HasValue || !dto.Trainer_Id.HasValue)
            return BadRequest(new { error = "Pet ID and Trainer ID required for booking" });

        var booking = new TrainingSession
        {
            PetId = dto.Pet_Id.Value,
            TrainerId = dto.Trainer_Id.Value,
            OwnerId = ownerId,
            SessionDate = dto.Session_Date,
            DurationMinutes = dto.Duration_Minutes ?? 60,
            Notes = dto.Notes,
            MinParticipants = dto.Min_Participants ?? 1,
            Status = "scheduled",
            IsCancelled = false,
            CreatedAt = DateTime.UtcNow
        };

        db.TrainingSessions.Add(booking);
        await db.SaveChangesAsync();

        return StatusCode(201, booking);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateSession(int id, [FromBody] SessionDto dto)
    {
        var session = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == id);
        if (session == null) return NotFound(new { error = "Session not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && session.OwnerId != userId)
            return StatusCode(403, new { error = "Access denied" });
        if (role == "trainer" && session.TrainerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        if (dto.Session_Date != default) session.SessionDate = dto.Session_Date;
        if (dto.Duration_Minutes.HasValue) session.DurationMinutes = dto.Duration_Minutes;
        if (!string.IsNullOrWhiteSpace(dto.Notes)) session.Notes = dto.Notes;
        if (dto.Min_Participants.HasValue) session.MinParticipants = dto.Min_Participants;
        if (!string.IsNullOrWhiteSpace(dto.Session_Type))
        {
            var switchingToRecurring = string.Equals(dto.Session_Type, "recurring_package", StringComparison.OrdinalIgnoreCase);
            var alreadyRecurring = string.Equals(session.SessionType, "recurring_package", StringComparison.OrdinalIgnoreCase);
            session.SessionType = dto.Session_Type;
            if (switchingToRecurring || alreadyRecurring)
            {
                if (switchingToRecurring && (!dto.StartDate.HasValue || !dto.WeeksDuration.HasValue || dto.WeeksDuration.Value < 1 || dto.WeeksDuration.Value > 52))
                    return BadRequest(new { error = "Start date and weeks duration (1–52) are required for recurring package" });
                if (dto.StartDate.HasValue)
                {
                    session.StartDate = dto.StartDate;
                    session.SessionDate = dto.StartDate.Value;
                }
                if (dto.WeeksDuration.HasValue)
                {
                    session.WeeksDuration = dto.WeeksDuration;
                    if (session.StartDate.HasValue)
                        session.EndDate = session.StartDate.Value.AddDays(7 * dto.WeeksDuration.Value);
                }
                if (dto.SessionsPerWeek.HasValue) session.SessionsPerWeek = dto.SessionsPerWeek;
                if (dto.RecurringSchedule != null) session.RecurringSchedule = dto.RecurringSchedule;
            }
        }
        // Always apply recurring fields when provided (e.g. partial update on existing recurring package)
        if (dto.StartDate.HasValue) session.StartDate = dto.StartDate;
        if (dto.EndDate.HasValue) session.EndDate = dto.EndDate;
        if (dto.WeeksDuration.HasValue) session.WeeksDuration = dto.WeeksDuration;
        if (dto.SessionsPerWeek.HasValue) session.SessionsPerWeek = dto.SessionsPerWeek;
        if (dto.RecurringSchedule != null) session.RecurringSchedule = dto.RecurringSchedule;
        if (dto.Capacity.HasValue) session.Capacity = dto.Capacity;
        if (dto.Price.HasValue) session.Price = dto.Price;
        if (dto.Allowed_Animal_Types != null) session.AllowedAnimalTypes = dto.Allowed_Animal_Types;
        if (dto.Allowed_Breeds != null) session.AllowedBreeds = dto.Allowed_Breeds;
        if (dto.Spay_Neuter_Required.HasValue) session.SpayNeuterRequired = dto.Spay_Neuter_Required;
        if (!string.IsNullOrWhiteSpace(dto.Status))
        {
            session.Status = dto.Status;

            if (dto.Status == "cancelled")
            {
                session.IsCancelled = true;
                if (!string.IsNullOrWhiteSpace(dto.Cancellation_Reason))
                    session.CancellationReason = dto.Cancellation_Reason;
                session.CurrentParticipants = 0;
            }
        }
        else if (!string.IsNullOrWhiteSpace(dto.Cancellation_Reason))
        {
            session.CancellationReason = dto.Cancellation_Reason;
        }

        // If a trainer sets a price after bookings exist (common for class sessions),
        // propagate the price to all sessions for that class occurrence and update pending payments.
        if (dto.Price.HasValue)
        {
            if (dto.Price.Value < 30m)
                return BadRequest(new { error = "Session price must be at least $30" });
            var newPrice = dto.Price.Value;
            var feePercentDefault = 3m;

            // For a class occurrence, update every row for this trainer+datetime.
            if (string.Equals(session.SessionType, "class", StringComparison.OrdinalIgnoreCase))
            {
                var related = await db.TrainingSessions
                    .Where(ts =>
                        ts.TrainerId == session.TrainerId &&
                        ts.SessionType == "class" &&
                        ts.SessionDate == session.SessionDate &&
                        (ts.IsCancelled == null || ts.IsCancelled == false) &&
                        ts.Status != "cancelled")
                    .ToListAsync();

                foreach (var ts in related)
                {
                    ts.Price = newPrice;
                }

                var relatedIds = related.Select(ts => ts.Id).ToList();
                if (relatedIds.Count > 0)
                {
                    var pendingPayments = await db.Payments
                        .Where(p => relatedIds.Contains(p.BookingId) && p.Status == "pending")
                        .ToListAsync();

                    foreach (var p in pendingPayments)
                    {
                        var ts = related.FirstOrDefault(x => x.Id == p.BookingId);
                        var feePercent = ts?.PlatformFeePercent ?? feePercentDefault;

                        p.TotalAmount = newPrice;
                        p.PlatformFee = Math.Round(newPrice * (feePercent / 100m), 2);
                        p.TrainerEarnings = Math.Round(newPrice - p.PlatformFee, 2);
                    }
                }
            }
            else
            {
                // Individual session: only affects this booking/payment.
                var pendingPayment = await db.Payments
                    .FirstOrDefaultAsync(p => p.BookingId == session.Id && p.Status == "pending");

                if (pendingPayment != null)
                {
                    var feePercent = session.PlatformFeePercent ?? feePercentDefault;
                    pendingPayment.TotalAmount = newPrice;
                    pendingPayment.PlatformFee = Math.Round(newPrice * (feePercent / 100m), 2);
                    pendingPayment.TrainerEarnings = Math.Round(newPrice - pendingPayment.PlatformFee, 2);
                }
            }
        }

        await db.SaveChangesAsync();

        return Ok(session);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "admin,trainer")]
    public async Task<IActionResult> DeleteSession(int id)
    {
        var session = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == id);
        if (session == null) return NotFound(new { error = "Session not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "trainer" && session.TrainerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        db.TrainingSessions.Remove(session);
        await db.SaveChangesAsync();

        return Ok(new { message = "Session deleted successfully" });
    }
}

