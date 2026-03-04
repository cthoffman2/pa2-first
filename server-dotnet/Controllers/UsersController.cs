using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public class UsersController(AppDbContext db) : ControllerBase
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

    [HttpGet]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetUsers()
    {
        var users = await db.Users
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.Role,
                u.Name,
                u.Phone,
                u.Address,
                u.Bio,
                u.Specialties,
                hourly_rate = u.HourlyRate,
                u.CreatedAt
            })
            .ToListAsync();
        return Ok(users);
    }

    [HttpGet("trainers")]
    public async Task<IActionResult> GetTrainers()
    {
        var trainers = await db.Users
            .Where(u => u.Role == "trainer")
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.Role,
                u.Name,
                u.Phone,
                u.Address,
                u.Bio,
                u.Specialties,
                hourly_rate = u.HourlyRate,
                u.CreatedAt
            })
            .ToListAsync();
        return Ok(trainers);
    }

    [HttpGet("pet-owners")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetPetOwners()
    {
        var owners = await db.Users
            .Where(u => u.Role == "pet_owner")
            .Select(u => new
            {
                u.Id,
                u.Name,
                u.Email,
                u.Phone
            })
            .ToListAsync();

        var ownerIds = owners.Select(o => o.Id).ToList();

        var petCounts = await db.Pets
            .Where(p => ownerIds.Contains(p.OwnerId))
            .GroupBy(p => p.OwnerId)
            .Select(g => new { OwnerId = g.Key, Count = g.Count() })
            .ToListAsync();

        var bookingQuery = await db.TrainingSessions
            .Where(ts => ts.OwnerId != null &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled" &&
                         ownerIds.Contains(ts.OwnerId!.Value))
            .GroupBy(ts => ts.OwnerId!.Value)
            .Select(g => new { OwnerId = g.Key, HasBookings = g.Any() })
            .ToListAsync();

        var petCountMap = petCounts.ToDictionary(x => x.OwnerId, x => x.Count);
        var bookingMap = bookingQuery.ToDictionary(x => x.OwnerId, x => x.HasBookings);

        var result = owners.Select(o => new
        {
            id = o.Id,
            name = o.Name,
            email = o.Email,
            phone = o.Phone ?? string.Empty,
            petCount = petCountMap.TryGetValue(o.Id, out var c) ? c : 0,
            hasBookings = bookingMap.TryGetValue(o.Id, out var hb) && hb
        });

        return Ok(result);
    }

    [HttpGet("trainers-list")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetTrainersList()
    {
        var trainers = await db.Users
            .Where(u => u.Role == "trainer")
            .OrderBy(u => u.Name)
            .ToListAsync();

        var trainerIds = trainers.Select(t => t.Id).ToList();

        var sessionsCounts = await db.TrainingSessions
            .Where(ts => trainerIds.Contains(ts.TrainerId))
            .GroupBy(ts => ts.TrainerId)
            .Select(g => new { TrainerId = g.Key, Count = g.Count() })
            .ToListAsync();

        var bookingCounts = await db.TrainingSessions
            .Where(ts => trainerIds.Contains(ts.TrainerId) &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .GroupBy(ts => ts.TrainerId)
            .Select(g => new { TrainerId = g.Key, Count = g.Count() })
            .ToListAsync();

        var reviews = await db.Reviews
            .Where(r => trainerIds.Contains(r.TrainerId) &&
                        (r.IsFlagged == false || r.IsFlagged == null))
            .GroupBy(r => r.TrainerId)
            .Select(g => new
            {
                TrainerId = g.Key,
                Count = g.Count(),
                AvgRating = g.Average(r => (double)r.Rating)
            })
            .ToListAsync();

        var payments = await db.Payments
            .Where(p => trainerIds.Contains(p.TrainerId) &&
                        (p.Status == "pending" || p.Status == "paid"))
            .ToListAsync();

        var balanceByTrainer = payments
            .GroupBy(p => p.TrainerId)
            .ToDictionary(
                g => g.Key,
                g => new
                {
                    Pending = g.Where(p => p.Status == "pending")
                               .Sum(p => p.TrainerEarnings),
                    TotalPaid = g.Where(p => p.Status == "paid")
                                 .Sum(p => p.TrainerEarnings)
                });

        var sessionMap = sessionsCounts.ToDictionary(x => x.TrainerId, x => x.Count);
        var bookingMap = bookingCounts.ToDictionary(x => x.TrainerId, x => x.Count);
        var reviewMap = reviews.ToDictionary(x => x.TrainerId, x => x);

        var result = trainers.Select(t =>
        {
            balanceByTrainer.TryGetValue(t.Id, out var bal);
            reviewMap.TryGetValue(t.Id, out var stats);

            return new
            {
                id = t.Id,
                name = t.Name,
                email = t.Email,
                phone = t.Phone ?? string.Empty,
                sessionCount = sessionMap.TryGetValue(t.Id, out var sCount) ? sCount : 0,
                bookingCount = bookingMap.TryGetValue(t.Id, out var bCount) ? bCount : 0,
                avgRating = stats != null ? Math.Round(stats.AvgRating, 1) : (double?)null,
                reviewCount = stats?.Count ?? 0,
                totalEarnings = bal?.TotalPaid ?? 0m,
                pendingPayments = bal?.Pending ?? 0m
            };
        });

        return Ok(result);
    }

    [HttpGet("{id:int}/owner-detail")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetOwnerDetail(int id)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id && u.Role == "pet_owner");
        if (user == null) return NotFound(new { error = "Pet owner not found" });

        var pets = await db.Pets
            .Where(p => p.OwnerId == id)
            .OrderBy(p => p.Name)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Species,
                p.Breed,
                animal_type = p.AnimalType
            })
            .ToListAsync();

        var bookings = await db.TrainingSessions
            .Where(ts => ts.OwnerId == id &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .Join(db.Users,
                  ts => ts.TrainerId,
                  t => t.Id,
                  (ts, t) => new
                  {
                      ts.Id,
                      ts.SessionDate,
                      ts.SessionType,
                      ts.Price,
                      trainer_name = t.Name
                  })
            .OrderByDescending(b => b.SessionDate)
            .ToListAsync();

        var totalSpent = bookings.Sum(b => b.Price ?? 0m);

        return Ok(new
        {
            user.Id,
            user.Email,
            user.Role,
            user.Name,
            user.Phone,
            user.Address,
            pets,
            bookings,
            totalBookings = bookings.Count,
            totalSpent = Math.Round(totalSpent, 2)
        });
    }

    [HttpGet("{id:int}/trainer-detail")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetTrainerDetail(int id)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id && u.Role == "trainer");
        if (user == null) return NotFound(new { error = "Trainer not found" });

        var sessionCount = await db.TrainingSessions
            .CountAsync(ts => ts.TrainerId == id);

        var bookingCount = await db.TrainingSessions
            .CountAsync(ts => ts.TrainerId == id &&
                              ts.PetId != null &&
                              (ts.IsCancelled == null || ts.IsCancelled == false) &&
                              ts.Status != "cancelled");

        var recentSessions = await db.TrainingSessions
            .Where(ts => ts.TrainerId == id)
            .OrderByDescending(ts => ts.SessionDate)
            .Take(15)
            .Select(ts => new
            {
                ts.Id,
                ts.SessionDate,
                ts.SessionType,
                ts.Price,
                ts.Status
            })
            .ToListAsync();

        var reviews = await db.Reviews
            .Where(r => r.TrainerId == id &&
                        (r.IsFlagged == false || r.IsFlagged == null))
            .Join(db.Users,
                  r => r.PetOwnerId,
                  u => u.Id,
                  (r, u) => new
                  {
                      r.Id,
                      r.Rating,
                      r.ReviewText,
                      r.CreatedAt,
                      owner_name = u.Name
                  })
            .OrderByDescending(r => r.CreatedAt)
            .Take(10)
            .ToListAsync();

        var payments = await db.Payments
            .Where(p => p.TrainerId == id && (p.Status == "pending" || p.Status == "paid"))
            .ToListAsync();

        var totalPaid = payments.Where(p => p.Status == "paid").Sum(p => p.TrainerEarnings);
        var pending = payments.Where(p => p.Status == "pending").Sum(p => p.TrainerEarnings);

        var reviewStats = await db.Reviews
            .Where(r => r.TrainerId == id && (r.IsFlagged == false || r.IsFlagged == null))
            .GroupBy(r => r.TrainerId)
            .Select(g => new
            {
                Count = g.Count(),
                AvgRating = g.Average(r => (double)r.Rating)
            })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            user.Id,
            user.Email,
            user.Role,
            user.Name,
            user.Phone,
            user.Address,
            user.Bio,
            user.Specialties,
            hourly_rate = user.HourlyRate,
            sessionCount,
            bookingCount,
            recentSessions,
            reviews,
            totalEarnings = totalPaid,
            pendingPayments = pending,
            avgRating = reviewStats != null ? Math.Round(reviewStats.AvgRating, 1) : (double?)null,
            reviewCount = reviewStats?.Count ?? 0
        });
    }
}

