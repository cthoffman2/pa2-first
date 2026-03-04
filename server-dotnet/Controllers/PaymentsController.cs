using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using ServerApi.Data;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/payments")]
[Authorize]
public class PaymentsController(AppDbContext db) : ControllerBase
{
    private int GetUserId()
    {
        var userIdStr = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
                        User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(userIdStr, out var id) ? id : 0;
    }

    [HttpGet("trainer/earnings")]
    [Authorize(Roles = "trainer")]
    public async Task<IActionResult> GetTrainerEarnings()
    {
        var trainerId = GetUserId();

        var payments = await db.Payments
            .Where(p => p.TrainerId == trainerId && (p.Status == "pending" || p.Status == "paid"))
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();

        var pending = payments.Where(p => p.Status == "pending").Sum(p => p.TrainerEarnings);
        var totalPaid = payments.Where(p => p.Status == "paid").Sum(p => p.TrainerEarnings);

        var breakdown = payments
            .Join(db.TrainingSessions,
                  p => p.BookingId,
                  ts => ts.Id,
                  (p, ts) => new { p.TrainerEarnings, SessionType = ts.SessionType ?? "individual" })
            .Where(x => x.SessionType == "class" || x.SessionType == "individual")
            .GroupBy(x => x.SessionType)
            .Select(g => new { Type = g.Key, Total = g.Sum(x => x.TrainerEarnings) })
            .ToList();

        var breakdownMap = new
        {
            @class = breakdown.FirstOrDefault(b => b.Type == "class")?.Total ?? 0m,
            individual = breakdown.FirstOrDefault(b => b.Type == "individual")?.Total ?? 0m
        };

        var latestPayments = payments
            .Join(db.TrainingSessions,
                  p => p.BookingId,
                  ts => ts.Id,
                  (p, ts) => new
                  {
                      id = p.Id,
                      booking_id = p.BookingId,
                      total_amount = p.TotalAmount,
                      platform_fee = p.PlatformFee,
                      trainer_earnings = p.TrainerEarnings,
                      status = p.Status,
                      created_at = p.CreatedAt,
                      session_type = ts.SessionType ?? "individual"
                  })
            .Take(10)
            .ToList();

        return Ok(new
        {
            pendingEarnings = pending,
            totalEarnings = totalPaid,
            payments = latestPayments,
            breakdownBySessionType = breakdownMap
        });
    }

    [HttpGet("admin/revenue")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> GetAdminRevenue()
    {
        var payments = await db.Payments
            .Where(p => p.Status == "pending" || p.Status == "paid")
            .ToListAsync();

        var pendingFees = payments.Where(p => p.Status == "pending").Sum(p => p.PlatformFee);
        var totalCollected = payments.Where(p => p.Status == "paid").Sum(p => p.PlatformFee);

        var pendingPayments = await db.Payments
            .Where(p => p.Status == "pending")
            .Join(db.Users,
                  p => p.TrainerId,
                  u => u.Id,
                  (p, u) => new
                  {
                      p.Id,
                      p.BookingId,
                      p.TrainerId,
                      p.TotalAmount,
                      p.PlatformFee,
                      p.TrainerEarnings,
                      p.Status,
                      p.CreatedAt,
                      trainer_name = u.Name
                  })
            .OrderBy(p => p.CreatedAt)
            .ToListAsync();

        return Ok(new
        {
            pendingFees,
            totalCollected,
            pendingPayments
        });
    }

    [HttpPost("mark-paid/{id:int}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> MarkPaid(int id)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.Id == id);
        if (payment == null) return NotFound(new { error = "Payment not found" });
        if (payment.Status != "pending") return BadRequest(new { error = "Payment is not pending" });

        payment.Status = "paid";
        await db.SaveChangesAsync();

        return Ok(payment);
    }
}

