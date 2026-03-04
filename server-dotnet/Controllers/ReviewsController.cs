using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/reviews")]
[Authorize]
public class ReviewsController(AppDbContext db) : ControllerBase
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

    public class ReviewCreateDto
    {
        public int Booking_Id { get; set; }
        public int Rating { get; set; }
        public string? Review_Text { get; set; }
    }

    [HttpPost]
    public async Task<IActionResult> CreateReview([FromBody] ReviewCreateDto dto)
    {
        var userId = GetUserId();
        var role = GetUserRole();
        if (role != "pet_owner")
            return StatusCode(403, new { error = "Only pet owners can leave reviews" });

        if (dto.Rating < 1 || dto.Rating > 5)
            return BadRequest(new { error = "Rating must be 1-5" });

        var booking = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == dto.Booking_Id);
        if (booking == null)
            return NotFound(new { error = "Booking not found" });

        if (booking.OwnerId != userId)
            return StatusCode(403, new { error = "You can only review your own bookings" });

        if (booking.IsCancelled == true || booking.Status == "cancelled")
            return BadRequest(new { error = "Cannot review cancelled sessions" });

        if (booking.SessionDate > DateTime.UtcNow)
            return BadRequest(new { error = "Cannot review until session date has passed" });

        var existing = await db.Reviews.FirstOrDefaultAsync(r => r.BookingId == dto.Booking_Id);
        if (existing != null)
            return BadRequest(new { error = "You have already reviewed this booking" });

        var review = new Review
        {
            TrainerId = booking.TrainerId,
            PetOwnerId = userId,
            BookingId = booking.Id,
            Rating = dto.Rating,
            ReviewText = string.IsNullOrWhiteSpace(dto.Review_Text) ? null : dto.Review_Text,
            // Auto-flag 1-star reviews for admin moderation
            IsFlagged = dto.Rating == 1,
            CreatedAt = DateTime.UtcNow
        };

        db.Reviews.Add(review);
        await db.SaveChangesAsync();

        return StatusCode(201, review);
    }

    [HttpGet("trainer/{trainerId:int}")]
    public async Task<IActionResult> GetTrainerReviews(int trainerId)
    {
        // Only return published (unflagged) reviews; flagged reviews are visible
        // exclusively via the admin flagged-reviews endpoint.
        var reviews = await db.Reviews
            .Where(r => r.TrainerId == trainerId && !r.IsFlagged)
            .Join(db.Users,
                  r => r.PetOwnerId,
                  u => u.Id,
                  (r, u) => new
                  {
                      r.Id,
                      r.TrainerId,
                      r.PetOwnerId,
                      r.BookingId,
                      r.Rating,
                      r.ReviewText,
                      r.IsFlagged,
                      r.CreatedAt,
                      owner_name = u.Name
                  })
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return Ok(reviews);
    }

    [HttpGet("trainer/{trainerId:int}/summary")]
    public async Task<IActionResult> GetTrainerSummary(int trainerId)
    {
        var stats = await db.Reviews
            .Where(r => r.TrainerId == trainerId && !r.IsFlagged)
            .GroupBy(r => r.TrainerId)
            .Select(g => new
            {
                count = g.Count(),
                avgRating = g.Average(r => (double)r.Rating)
            })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            count = stats?.count ?? 0,
            avgRating = stats != null ? Math.Round(stats.avgRating, 1) : (double?)null
        });
    }

    [HttpGet("for-session/{sessionId:int}")]
    public async Task<IActionResult> GetSessionReviews(int sessionId)
    {
        var session = await db.TrainingSessions.FirstOrDefaultAsync(ts => ts.Id == sessionId);
        if (session == null)
            return NotFound(new { error = "Session not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "trainer" && session.TrainerId != userId)
            return StatusCode(403, new { error = "Access denied" });

        var sessionIds = await db.TrainingSessions
            .Where(ts => ts.TrainerId == session.TrainerId &&
                         ts.SessionDate == session.SessionDate)
            .Select(ts => ts.Id)
            .ToListAsync();

        var reviews = await db.Reviews
            .Where(r => sessionIds.Contains(r.BookingId) && !r.IsFlagged)
            .Join(db.Users,
                  r => r.PetOwnerId,
                  u => u.Id,
                  (r, u) => new { r, owner_name = u.Name })
            .Join(db.TrainingSessions,
                  ru => ru.r.BookingId,
                  ts => ts.Id,
                  (ru, ts) => new { ru.r, ru.owner_name, ts })
            .Join(db.Pets,
                  rut => rut.ts.PetId,
                  p => p.Id,
                  (rut, p) => new
                  {
                      rut.r.Id,
                      rut.r.Rating,
                      rut.r.ReviewText,
                      rut.r.CreatedAt,
                      owner_name = rut.owner_name,
                      pet_name = p.Name
                  })
            .OrderByDescending(x => x.CreatedAt)
            .ToListAsync();

        double? avgRating = null;
        if (reviews.Count > 0)
            avgRating = Math.Round(reviews.Average(r => (double)r.Rating), 1);

        return Ok(new { reviews, avgRating });
    }

    [HttpGet("trainers-stats")]
    public async Task<IActionResult> GetTrainersStats([FromQuery] string? trainerIds, [FromQuery] string? ids)
    {
        var idsParam = trainerIds ?? ids;
        var list = new List<int>();
        if (!string.IsNullOrWhiteSpace(idsParam))
        {
            list = idsParam.Split(',')
                .Select(s => s.Trim())
                .Where(s => int.TryParse(s, out _))
                .Select(int.Parse)
                .ToList();
        }

        if (list.Count == 0) return Ok(new { });

        var stats = await db.Reviews
            .Where(r => list.Contains(r.TrainerId) && !r.IsFlagged)
            .GroupBy(r => r.TrainerId)
            .Select(g => new
            {
                trainer_id = g.Key,
                count = g.Count(),
                avgRating = g.Average(r => (double)r.Rating)
            })
            .ToListAsync();

        var result = stats.ToDictionary(
            s => s.trainer_id,
            s => new
            {
                count = s.count,
                avgRating = Math.Round(s.avgRating, 1)
            });

        return Ok(result);
    }

    [HttpGet("flagged")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetFlagged()
    {
        var reviews = await db.Reviews
            .Where(r => r.IsFlagged)
            .Join(db.Users,
                  r => r.PetOwnerId,
                  u => u.Id,
                  (r, u) => new { r, owner_name = u.Name })
            .Join(db.Users,
                  ru => ru.r.TrainerId,
                  t => t.Id,
                  (ru, t) => new
                  {
                      ru.r.Id,
                      ru.r.TrainerId,
                      ru.r.PetOwnerId,
                      ru.r.BookingId,
                      ru.r.Rating,
                      ru.r.ReviewText,
                      ru.r.IsFlagged,
                      ru.r.CreatedAt,
                      owner_name = ru.owner_name,
                      trainer_name = t.Name
                  })
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();

        return Ok(reviews);
    }

    public class FlagDto
    {
        public bool? Flagged { get; set; }
    }

    [HttpPatch("{id:int}/flag")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> FlagReview(int id, [FromBody] FlagDto dto)
    {
        var review = await db.Reviews.FirstOrDefaultAsync(r => r.Id == id);
        if (review == null) return NotFound(new { error = "Review not found" });

        var flagged = dto.Flagged == true;
        review.IsFlagged = flagged;

        await db.SaveChangesAsync();

        return Ok(review);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> DeleteReview(int id)
    {
        var review = await db.Reviews.FirstOrDefaultAsync(r => r.Id == id);
        if (review == null) return NotFound(new { error = "Review not found" });

        db.Reviews.Remove(review);
        await db.SaveChangesAsync();
        return Ok(new { message = "Review deleted" });
    }
}

