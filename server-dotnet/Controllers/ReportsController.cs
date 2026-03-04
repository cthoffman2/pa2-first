using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize(Roles = "admin")]
public class ReportsController(AppDbContext db) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        var totalRevenue = await db.Payments
            .Where(p => p.Status == "paid")
            .SumAsync(p => (decimal?)p.PlatformFee) ?? 0m;

        var pendingFees = await db.Payments
            .Where(p => p.Status == "pending")
            .SumAsync(p => (decimal?)p.PlatformFee) ?? 0m;

        var activeTrainers = await db.Users.CountAsync(u => u.Role == "trainer");
        var petOwners = await db.Users.CountAsync(u => u.Role == "pet_owner");

        var now = DateTime.UtcNow;
        var firstOfThisMonth = new DateTime(now.Year, now.Month, 1);
        var firstOfLastMonth = firstOfThisMonth.AddMonths(-1);
        var firstOfNextMonth = firstOfThisMonth.AddMonths(1);

        var bookingsThisMonth = await db.TrainingSessions
            .CountAsync(ts =>
                ts.PetId != null &&
                (ts.IsCancelled == null || ts.IsCancelled == false) &&
                ts.Status != "cancelled" &&
                ts.SessionDate >= firstOfThisMonth &&
                ts.SessionDate < firstOfNextMonth);

        var bookingsLastMonth = await db.TrainingSessions
            .CountAsync(ts =>
                ts.PetId != null &&
                (ts.IsCancelled == null || ts.IsCancelled == false) &&
                ts.Status != "cancelled" &&
                ts.SessionDate >= firstOfLastMonth &&
                ts.SessionDate < firstOfThisMonth);

        var pendingPaymentsCount = await db.Payments.CountAsync(p => p.Status == "pending");
        var flaggedReviewsCount = await db.Reviews.CountAsync(r => r.IsFlagged);

        var thisMonthRevenue = await db.Payments
            .Where(p => p.Status == "paid" &&
                        p.CreatedAt >= firstOfThisMonth &&
                        p.CreatedAt < firstOfNextMonth)
            .SumAsync(p => (decimal?)p.PlatformFee) ?? 0m;

        var lastMonthRevenue = await db.Payments
            .Where(p => p.Status == "paid" &&
                        p.CreatedAt >= firstOfLastMonth &&
                        p.CreatedAt < firstOfThisMonth)
            .SumAsync(p => (decimal?)p.PlatformFee) ?? 0m;

        double revenueTrend;
        if (lastMonthRevenue > 0)
            revenueTrend = (double)((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue * 100m);
        else
            revenueTrend = thisMonthRevenue > 0 ? 100.0 : 0.0;

        var last30 = now.AddDays(-30);
        var revenueLast30Days = await db.Payments
            .Where(p => p.Status == "paid" && p.CreatedAt >= last30)
            .GroupBy(p => p.CreatedAt.Date)
            .Select(g => new
            {
                Day = g.Key,
                Collected = g.Sum(p => p.PlatformFee)
            })
            .OrderBy(x => x.Day)
            .ToListAsync();

        var latestBookings = await db.TrainingSessions
            .Where(ts => ts.PetId != null)
            .OrderByDescending(ts => ts.SessionDate)
            .Take(5)
            .Join(db.Users,
                  ts => ts.OwnerId,
                  u => u.Id,
                  (ts, po) => new { ts, owner_name = po.Name })
            .Join(db.Users,
                  tou => tou.ts.TrainerId,
                  t => t.Id,
                  (tou, t) => new
                  {
                      tou.ts.Id,
                      tou.ts.SessionDate,
                      tou.ts.Status,
                      tou.ts.Price,
                      owner_name = tou.owner_name,
                      trainer_name = t.Name
                  })
            .ToListAsync();

        var latestReviews = await db.Reviews
            .Where(r => !r.IsFlagged)
            .OrderByDescending(r => r.CreatedAt)
            .Take(5)
            .Join(db.Users,
                  r => r.TrainerId,
                  t => t.Id,
                  (r, t) => new { r, trainer_name = t.Name })
            .Join(db.Users,
                  rt => rt.r.PetOwnerId,
                  u => u.Id,
                  (rt, u) => new
                  {
                      rt.r.Id,
                      rt.r.Rating,
                      rt.r.CreatedAt,
                      trainer_name = rt.trainer_name,
                      owner_name = u.Name
                  })
            .ToListAsync();

        var pendingPayments = await db.Payments
            .Where(p => p.Status == "pending")
            .OrderBy(p => p.CreatedAt)
            .Take(10)
            .Join(db.Users,
                  p => p.TrainerId,
                  u => u.Id,
                  (p, u) => new
                  {
                      p.Id,
                      p.PlatformFee,
                      p.TrainerEarnings,
                      trainer_name = u.Name
                  })
            .ToListAsync();

        // Sessions below minimum enrollment (simplified)
        var upcomingClasses = await db.TrainingSessions
            .Where(ts =>
                (ts.IsCancelled == null || ts.IsCancelled == false) &&
                ts.Status == "scheduled" &&
                ts.SessionType == "class" &&
                ts.SessionDate.Date >= now.Date)
            .ToListAsync();

        var belowMin = upcomingClasses
            .Select(ts => new
            {
                ts.Id,
                ts.SessionDate,
                ts.SessionType,
                ts.Capacity,
                ts.MinParticipants,
                Enrolled = ts.CurrentParticipants ?? 0
            })
            .Where(x => x.Enrolled < (x.MinParticipants ?? 1))
            .ToList();

        return Ok(new
        {
            metrics = new
            {
                totalRevenue,
                revenueTrend = Math.Round(revenueTrend, 1),
                activeTrainers,
                petOwners,
                bookingsThisMonth,
                bookingsLastMonth,
                pendingPayments = pendingPaymentsCount,
                pendingPaymentsAmount = pendingFees,
                flaggedReviews = flaggedReviewsCount
            },
            latestBookings,
            latestReviews,
            revenueChart = revenueLast30Days.Select(r => new
            {
                date = r.Day.ToString("yyyy-MM-dd"),
                fees = Math.Round(r.Collected, 2)
            }),
            alerts = new
            {
                pendingPayments,
                flaggedReviews = flaggedReviewsCount,
                sessionsBelowEnrollment = belowMin
            }
        });
    }

    public class ReportQuery
    {
        public string? DateStart { get; set; }
        public string? DateEnd { get; set; }
        public int? TrainerId { get; set; }
        public string? SessionType { get; set; }
    }

    [HttpGet]
    public async Task<IActionResult> GetReports([FromQuery] ReportQuery query)
    {
        DateTime? dateStart = null, dateEnd = null;
        if (!string.IsNullOrWhiteSpace(query.DateStart) &&
            DateTime.TryParse(query.DateStart, out var ds)) dateStart = ds.Date;
        if (!string.IsNullOrWhiteSpace(query.DateEnd) &&
            DateTime.TryParse(query.DateEnd, out var de)) dateEnd = de.Date.AddDays(1).AddTicks(-1);

        var allPayments = await db.Payments
            .Where(p => p.Status == "pending" || p.Status == "paid")
            .ToListAsync();

        var allPendingFees = allPayments.Where(p => p.Status == "pending").Sum(p => p.PlatformFee);
        var allCollected = allPayments.Where(p => p.Status == "paid").Sum(p => p.PlatformFee);

        decimal rangeCollected = 0m, rangePending = 0m;
        if (dateStart.HasValue || dateEnd.HasValue)
        {
            var range = allPayments.AsEnumerable()
                .Where(p =>
                    (!dateStart.HasValue || p.CreatedAt >= dateStart.Value) &&
                    (!dateEnd.HasValue || p.CreatedAt <= dateEnd.Value));
            rangeCollected = range.Where(p => p.Status == "paid").Sum(p => p.PlatformFee);
            rangePending = range.Where(p => p.Status == "pending").Sum(p => p.PlatformFee);
        }
        else
        {
            rangeCollected = allCollected;
            rangePending = allPendingFees;
        }

        var revenueByMonth = allPayments
            .Where(p => p.Status == "pending" || p.Status == "paid")
            .GroupBy(p => new { p.CreatedAt.Year, p.CreatedAt.Month })
            .OrderByDescending(g => g.Key.Year).ThenByDescending(g => g.Key.Month)
            .Take(12)
            .Select(g => new
            {
                month = $"{g.Key.Year:D4}-{g.Key.Month:D2}",
                collected = g.Where(p => p.Status == "paid").Sum(p => p.PlatformFee),
                pending = g.Where(p => p.Status == "pending").Sum(p => p.PlatformFee)
            })
            .ToList();

        var sessionsQuery = db.TrainingSessions.AsQueryable();
        if (dateStart.HasValue)
            sessionsQuery = sessionsQuery.Where(ts => ts.SessionDate >= dateStart.Value);
        if (dateEnd.HasValue)
            sessionsQuery = sessionsQuery.Where(ts => ts.SessionDate <= dateEnd.Value);
        if (query.TrainerId.HasValue)
            sessionsQuery = sessionsQuery.Where(ts => ts.TrainerId == query.TrainerId.Value);
        if (!string.IsNullOrWhiteSpace(query.SessionType))
            sessionsQuery = sessionsQuery.Where(ts =>
                (ts.SessionType ?? "individual") == query.SessionType);

        var projectedFees = await sessionsQuery
            .Where(ts =>
                (ts.IsCancelled == null || ts.IsCancelled == false) &&
                ts.Status == "scheduled" &&
                ts.SessionDate >= DateTime.UtcNow &&
                ts.PetId != null &&
                ts.Price != null &&
                ts.Price > 0)
            .SumAsync(ts => (decimal?)ts.Price * 0.03m) ?? 0m;

        var pendingPaymentsList = await db.Payments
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

        var completedPaymentsCount = await db.Payments.CountAsync(p => p.Status == "paid");

        var trainers = await db.Users
            .Where(u => u.Role == "trainer")
            .OrderBy(u => u.Name)
            .ToListAsync();

        var trainerIds = trainers.Select(t => t.Id).ToList();

        var sessionsForTrainerStats = db.TrainingSessions.AsQueryable();
        if (dateStart.HasValue)
            sessionsForTrainerStats = sessionsForTrainerStats.Where(ts => ts.SessionDate >= dateStart.Value);
        if (dateEnd.HasValue)
            sessionsForTrainerStats = sessionsForTrainerStats.Where(ts => ts.SessionDate <= dateEnd.Value);
        if (!string.IsNullOrWhiteSpace(query.SessionType))
            sessionsForTrainerStats = sessionsForTrainerStats.Where(ts =>
                (ts.SessionType ?? "individual") == query.SessionType);

        var sessionsCountByTrainer = await sessionsForTrainerStats
            .Where(ts => trainerIds.Contains(ts.TrainerId))
            .GroupBy(ts => ts.TrainerId)
            .Select(g => new { TrainerId = g.Key, Count = g.Count() })
            .ToListAsync();

        var bookingsCountByTrainer = await db.TrainingSessions
            .Where(ts => trainerIds.Contains(ts.TrainerId) &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .GroupBy(ts => ts.TrainerId)
            .Select(g => new { TrainerId = g.Key, Count = g.Count() })
            .ToListAsync();

        var reviewStatsByTrainer = await db.Reviews
            .Where(r => trainerIds.Contains(r.TrainerId) && !r.IsFlagged)
            .GroupBy(r => r.TrainerId)
            .Select(g => new
            {
                TrainerId = g.Key,
                Count = g.Count(),
                AvgRating = g.Average(r => (double)r.Rating)
            })
            .ToListAsync();

        var paymentsByTrainer = await db.Payments
            .Where(p => trainerIds.Contains(p.TrainerId) &&
                        (p.Status == "pending" || p.Status == "paid"))
            .ToListAsync();

        var paymentsMap = paymentsByTrainer
            .GroupBy(p => p.TrainerId)
            .ToDictionary(
                g => g.Key,
                g => new
                {
                    Pending = g.Where(p => p.Status == "pending").Sum(p => p.TrainerEarnings),
                    TotalPaid = g.Where(p => p.Status == "paid").Sum(p => p.TrainerEarnings)
                });

        var sessionsMap = sessionsCountByTrainer.ToDictionary(x => x.TrainerId, x => x.Count);
        var bookingsMap = bookingsCountByTrainer.ToDictionary(x => x.TrainerId, x => x.Count);
        var reviewMap = reviewStatsByTrainer.ToDictionary(x => x.TrainerId, x => x);

        var trainersReport = trainers.Select(t =>
        {
            paymentsMap.TryGetValue(t.Id, out var bal);
            reviewMap.TryGetValue(t.Id, out var stats);
            return new
            {
                id = t.Id,
                name = t.Name,
                email = t.Email,
                session_count = sessionsMap.TryGetValue(t.Id, out var sc) ? sc : 0,
                booking_count = bookingsMap.TryGetValue(t.Id, out var bc) ? bc : 0,
                avg_rating = stats != null ? Math.Round(stats.AvgRating, 1) : (double?)null,
                review_count = stats?.Count ?? 0,
                total_earnings = bal?.TotalPaid ?? 0m,
                pending_payments = bal?.Pending ?? 0m
            };
        });

        var petsByType = await db.Pets
            .GroupBy(p => p.AnimalType ?? p.Species ?? "other")
            .Select(g => new
            {
                type = g.Key,
                count = g.Count()
            })
            .OrderByDescending(x => x.count)
            .ToListAsync();

        var topBreeds = await db.Pets
            .Where(p => p.Breed != null && p.Breed.Trim() != "")
            .GroupBy(p => p.Breed!.ToLower().Trim())
            .Select(g => new
            {
                breed = g.Key,
                count = g.Count()
            })
            .OrderByDescending(x => x.count)
            .Take(15)
            .ToListAsync();

        var spayNeuter = await db.Pets
            .GroupBy(p => 1)
            .Select(g => new
            {
                neuteredCount = g.Count(p => p.IsNeutered || p.IsSpayed),
                total = g.Count()
            })
            .FirstOrDefaultAsync() ?? new { neuteredCount = 0, total = 0 };

        var ownersWithBookings = await db.TrainingSessions
            .Where(ts => ts.OwnerId != null &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .Select(ts => ts.OwnerId!.Value)
            .Distinct()
            .CountAsync();

        var allPetOwners = await db.Users.CountAsync(u => u.Role == "pet_owner");

        var bookingsByStatus = await db.TrainingSessions
            .Where(ts => ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false))
            .GroupBy(ts => ts.Status ?? "scheduled")
            .Select(g => new { status = g.Key, count = g.Count() })
            .ToListAsync();

        var bookingsByType = await db.TrainingSessions
            .Where(ts => ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false))
            .GroupBy(ts => ts.SessionType ?? "individual")
            .Select(g => new { session_type = g.Key, count = g.Count() })
            .ToListAsync();

        var repeatCustomers = await db.TrainingSessions
            .Where(ts => ts.OwnerId != null &&
                         ts.PetId != null &&
                         (ts.IsCancelled == null || ts.IsCancelled == false) &&
                         ts.Status != "cancelled")
            .GroupBy(ts => ts.OwnerId!.Value)
            .Where(g => g.Count() > 1)
            .Select(g => new { owner_id = g.Key, booking_count = g.Count() })
            .ToListAsync();

        // Booking stats: combine session data with payment cancellations.
        // totalBookings = active (non-cancelled) bookings with a pet.
        var totalBookings = await db.TrainingSessions
            .CountAsync(ts => ts.PetId != null &&
                              (ts.IsCancelled == null || ts.IsCancelled == false) &&
                              ts.Status != "cancelled");

        // Cancellations from sessions that remain as distinct booking rows.
        var cancelledFromSessions = await db.TrainingSessions
            .CountAsync(ts => ts.PetId != null &&
                              ((ts.IsCancelled ?? false) || ts.Status == "cancelled"));

        // Cancellations where the original session row was reopened but the payment is cancelled.
        var cancelledFromPayments = await db.Payments
            .CountAsync(p => p.Status == "cancelled");

        var cancelledCount = cancelledFromSessions + cancelledFromPayments;

        var totalWithCancelled = totalBookings + cancelledCount;
        double cancellationRate = 0;
        if (totalWithCancelled > 0)
            cancellationRate = Math.Round((double)cancelledCount / totalWithCancelled * 1000) / 10.0;

        // Review-level aggregate stats for reports (exclude flagged from public stats).
        var globalReviewStats = await db.Reviews
            .Where(r => !r.IsFlagged)
            .GroupBy(_ => 1)
            .Select(g => new
            {
                Count = g.Count(),
                AvgRating = g.Average(r => (double)r.Rating)
            })
            .FirstOrDefaultAsync();

        var totalFlaggedReviews = await db.Reviews.CountAsync(r => r.IsFlagged);

        var latestReviews = await db.Reviews
            .OrderByDescending(r => r.CreatedAt)
            .Join(db.Users,
                  r => r.TrainerId,
                  t => t.Id,
                  (r, t) => new { r, trainer_name = t.Name })
            .Join(db.Users,
                  rt => rt.r.PetOwnerId,
                  o => o.Id,
                  (rt, o) => new
                  {
                      rt.r.Id,
                      rt.r.TrainerId,
                      rt.r.PetOwnerId,
                      rt.r.BookingId,
                      rt.r.Rating,
                      rt.r.ReviewText,
                      rt.r.CreatedAt,
                      trainer_name = rt.trainer_name,
                      owner_name = o.Name
                  })
            .ToListAsync();

        return Ok(new
        {
            revenue = new
            {
                all_time_total = allCollected,
                all_time_pending = allPendingFees,
                by_date_range = new
                {
                    total_collected = Math.Round(rangeCollected, 2),
                    pending_fees = Math.Round(rangePending, 2)
                },
                by_month = revenueByMonth.Select(r => new
                {
                    r.month,
                    collected = Math.Round(r.collected, 2),
                    pending = Math.Round(r.pending, 2)
                }),
                projected_fees = Math.Round(projectedFees, 2),
                pending_payments_list = pendingPaymentsList,
                completed_payments_count = completedPaymentsCount
            },
            trainers = trainersReport,
            pets = new
            {
                by_type = petsByType,
                top_breeds = topBreeds,
                spay_neuter = new
                {
                    neutered_count = spayNeuter.neuteredCount,
                    total = spayNeuter.total
                },
                active_owners = ownersWithBookings,
                total_owners = allPetOwners
            },
            bookings = new
            {
                by_status = bookingsByStatus,
                by_type = bookingsByType,
                repeat_customers = repeatCustomers.Count,
                repeat_customers_detail = repeatCustomers,
                total_completed_scheduled = totalBookings,
                total_cancelled = cancelledCount,
                cancellation_rate = cancellationRate
            },
            reviews = new
            {
                total_published = globalReviewStats?.Count ?? 0,
                avg_rating = globalReviewStats != null ? Math.Round(globalReviewStats.AvgRating, 1) : (double?)null,
                flagged = totalFlaggedReviews,
                latest = latestReviews
            }
        });
    }
}

