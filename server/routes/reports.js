import express from 'express';
import { dbAll, dbGet } from '../db/init.js';
import { Payment } from '../models/Payment.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

// Admin dashboard: metrics, recent activity, revenue chart, alerts
router.get('/dashboard', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const revenue = await Payment.getPlatformRevenue();

    const activeTrainersCount = await dbGet("SELECT COUNT(*) as c FROM users WHERE role = 'trainer'", []);
    const petOwnersCount = await dbGet("SELECT COUNT(*) as c FROM users WHERE role = 'pet_owner'", []);
    const bookingsThisMonth = await dbGet(
      `SELECT COUNT(*) as c FROM training_sessions
       WHERE pet_id IS NOT NULL AND (COALESCE(is_cancelled, 0) = 0) AND COALESCE(status, '') != 'cancelled'
       AND strftime('%Y-%m', session_date) = strftime('%Y-%m', 'now')`,
      []
    );
    const bookingsLastMonth = await dbGet(
      `SELECT COUNT(*) as c FROM training_sessions
       WHERE pet_id IS NOT NULL AND (COALESCE(is_cancelled, 0) = 0) AND COALESCE(status, '') != 'cancelled'
       AND strftime('%Y-%m', session_date) = strftime('%Y-%m', date('now', '-1 month'))`,
      []
    );
    const pendingPaymentsCount = await dbGet(
      "SELECT COUNT(*) as c FROM payments WHERE status = 'pending'",
      []
    );
    const flaggedCount = await dbGet("SELECT COUNT(*) as c FROM reviews WHERE is_flagged = 1", []);

    const thisMonth = await dbAll(`
      SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END), 0) as total
      FROM payments WHERE status IN ('pending', 'paid')
      AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
    `);
    const lastMonth = await dbAll(`
      SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END), 0) as total
      FROM payments WHERE status IN ('pending', 'paid')
      AND strftime('%Y-%m', created_at) = strftime('%Y-%m', date('now', '-1 month'))
    `);
    const thisMonthTotal = thisMonth?.[0]?.total != null ? Number(thisMonth[0].total) : 0;
    const lastMonthTotal = lastMonth?.[0]?.total != null ? Number(lastMonth[0].total) : 0;
    const revenueTrend = lastMonthTotal > 0
      ? ((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100
      : (thisMonthTotal > 0 ? 100 : 0);

    const revenueLast30Days = await dbAll(`
      SELECT date(created_at) as day, SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END) as collected
      FROM payments WHERE status IN ('pending', 'paid')
      AND created_at >= date('now', '-30 days')
      GROUP BY date(created_at) ORDER BY day ASC
    `);

    const latestBookings = await dbAll(`
      SELECT ts.id, ts.session_date, ts.status, ts.price,
             po.name as owner_name, t.name as trainer_name, p.name as pet_name
      FROM training_sessions ts
      LEFT JOIN users po ON ts.owner_id = po.id
      LEFT JOIN users t ON ts.trainer_id = t.id
      LEFT JOIN pets p ON ts.pet_id = p.id
      WHERE ts.pet_id IS NOT NULL
      ORDER BY ts.session_date DESC LIMIT 5
    `);

    const latestReviews = await dbAll(`
      SELECT r.id, r.rating, r.created_at, t.name as trainer_name, u.name as owner_name
      FROM reviews r
      JOIN users t ON r.trainer_id = t.id
      JOIN users u ON r.pet_owner_id = u.id
      WHERE (r.is_flagged = 0 OR r.is_flagged IS NULL)
      ORDER BY r.created_at DESC LIMIT 5
    `);

    const pendingPayments = await dbAll(`
      SELECT p.id, p.platform_fee, p.trainer_earnings, u.name as trainer_name
      FROM payments p JOIN users u ON p.trainer_id = u.id
      WHERE p.status = 'pending' ORDER BY p.created_at ASC LIMIT 10
    `);

    let belowMin = [];
    try {
      const sessionsBelowEnrollment = await dbAll(`
        SELECT ts.id, ts.session_date, ts.session_type, ts.capacity, ts.min_participants,
               (SELECT COUNT(*) FROM training_sessions b WHERE b.trainer_id = ts.trainer_id
                AND b.session_date = ts.session_date AND b.pet_id IS NOT NULL
                AND (COALESCE(b.is_cancelled, 0) = 0)) as enrolled
        FROM training_sessions ts
        WHERE (COALESCE(ts.is_cancelled, 0) = 0) AND COALESCE(ts.status, '') = 'scheduled'
          AND date(ts.session_date) >= date('now') AND COALESCE(ts.session_type, '') = 'class'
          AND COALESCE(ts.capacity, 0) > 0
      `);
      belowMin = (sessionsBelowEnrollment || [])
        .map(s => ({ ...s, enrolled: Number(s.enrolled) || 0, min: Number(s.min_participants) || 1 }))
        .filter(s => s.enrolled < s.min);
    } catch (e) {
      console.error('sessionsBelowEnrollment error:', e);
    }

    res.json({
      metrics: {
        totalRevenue: revenue.totalCollected,
        revenueTrend: Math.round(revenueTrend * 10) / 10,
        activeTrainers: activeTrainersCount?.c ?? 0,
        petOwners: petOwnersCount?.c ?? 0,
        bookingsThisMonth: bookingsThisMonth?.c ?? 0,
        bookingsLastMonth: bookingsLastMonth?.c ?? 0,
        pendingPayments: pendingPaymentsCount?.c ?? 0,
        pendingPaymentsAmount: revenue.pendingFees,
        flaggedReviews: flaggedCount?.c ?? 0,
      },
      latestBookings: latestBookings || [],
      latestReviews: latestReviews || [],
      revenueChart: revenueLast30Days?.map(r => ({
        date: r.day,
        fees: Math.round(Number(r.collected || 0) * 100) / 100,
      })) || [],
      alerts: {
        pendingPayments: pendingPayments || [],
        flaggedReviews: flaggedCount?.c ?? 0,
        sessionsBelowEnrollment: belowMin || [],
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

function parseFilters(req) {
  const { dateStart, dateEnd, trainerId, sessionType } = req.query;
  return {
    dateStart: dateStart || null,
    dateEnd: dateEnd || null,
    trainerId: trainerId ? parseInt(trainerId, 10) : null,
    sessionType: sessionType || null,
  };
}

function buildSessionWhere(filters) {
  const conditions = ['1=1'];
  const params = [];
  if (filters.dateStart) {
    conditions.push("date(ts.session_date) >= date(?)");
    params.push(filters.dateStart);
  }
  if (filters.dateEnd) {
    conditions.push("date(ts.session_date) <= date(?)");
    params.push(filters.dateEnd);
  }
  if (filters.trainerId) {
    conditions.push('ts.trainer_id = ?');
    params.push(filters.trainerId);
  }
  if (filters.sessionType) {
    conditions.push('COALESCE(ts.session_type, ?) = ?');
    params.push('individual', filters.sessionType);
  }
  return { where: conditions.join(' AND '), params };
}

router.get('/', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const filters = parseFilters(req);
    const { where: sessionWhere, params: sessionParams } = buildSessionWhere(filters);

    // Revenue: all-time and filtered
    const revenueAll = await Payment.getPlatformRevenue();
    let revenueByDateRange = { totalCollected: 0, pendingFees: 0 };
    if (filters.dateStart || filters.dateEnd) {
      const dateCond = [];
      const payParams = [];
      if (filters.dateStart) { dateCond.push("date(created_at) >= date(?)"); payParams.push(filters.dateStart); }
      if (filters.dateEnd) { dateCond.push("date(created_at) <= date(?)"); payParams.push(filters.dateEnd); }
      const revRows = await dbAll(`
        SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END), 0) as total_collected,
               COALESCE(SUM(CASE WHEN status = 'pending' THEN platform_fee ELSE 0 END), 0) as pending_fees
        FROM payments WHERE status IN ('pending', 'paid') AND ${dateCond.join(' AND ')}
      `, payParams);
      if (revRows?.[0]) {
        revenueByDateRange = {
          totalCollected: Math.round(Number(revRows[0].total_collected) * 100) / 100,
          pendingFees: Math.round(Number(revRows[0].pending_fees) * 100) / 100,
        };
      }
    } else {
      revenueByDateRange = revenueAll;
    }

    const revenueByMonth = await dbAll(`
      SELECT strftime('%Y-%m', created_at) as month,
             SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END) as collected,
             SUM(CASE WHEN status = 'pending' THEN platform_fee ELSE 0 END) as pending
      FROM payments WHERE status IN ('pending', 'paid')
      GROUP BY strftime('%Y-%m', created_at)
      ORDER BY month DESC
      LIMIT 12
    `);

    const projectedRevenue = await dbAll(`
      SELECT COALESCE(SUM(ts.price), 0) * 0.03 as projected_fees
      FROM training_sessions ts
      WHERE ${sessionWhere}
        AND (ts.is_cancelled = 0 OR ts.is_cancelled IS NULL)
        AND ts.status = 'scheduled'
        AND date(ts.session_date) >= date('now')
        AND ts.pet_id IS NOT NULL
        AND ts.price IS NOT NULL AND ts.price > 0
    `, sessionParams);
    const projected = projectedRevenue?.[0]?.projected_fees != null
      ? Math.round(Number(projectedRevenue[0].projected_fees) * 100) / 100 : 0;

    const pendingPaymentsList = await dbAll(`
      SELECT p.*, u.name as trainer_name
      FROM payments p
      JOIN users u ON p.trainer_id = u.id
      WHERE p.status = 'pending'
      ORDER BY p.created_at ASC
    `);
    const completedPaymentsCount = await dbGet(
      "SELECT COUNT(*) as c FROM payments WHERE status = 'paid'",
      []
    );

    // Trainers report
    const trainers = await dbAll(
      "SELECT id, name, email FROM users WHERE role = 'trainer' ORDER BY name",
      []
    );
    const trainerIds = trainers.map(t => t.id);
    const trainerStats = await Promise.all(trainerIds.map(async (tid) => {
      const sessionCond = ['trainer_id = ?'];
      const sessionParamsT = [tid];
      if (filters.dateStart) { sessionCond.push('date(session_date) >= date(?)'); sessionParamsT.push(filters.dateStart); }
      if (filters.dateEnd) { sessionCond.push('date(session_date) <= date(?)'); sessionParamsT.push(filters.dateEnd); }
      if (filters.sessionType) { sessionCond.push('COALESCE(session_type, ?) = ?'); sessionParamsT.push('individual', filters.sessionType); }
      const sessionsCount = await dbGet(
        `SELECT COUNT(*) as c FROM training_sessions WHERE ${sessionCond.join(' AND ')}`,
        sessionParamsT
      ).catch(() => ({ c: 0 }));
      const bookingsCount = await dbGet(
        `SELECT COUNT(*) as c FROM training_sessions WHERE trainer_id = ? AND pet_id IS NOT NULL AND (is_cancelled = 0 OR is_cancelled IS NULL) AND status != 'cancelled' ${filters.dateStart ? ' AND date(session_date) >= date(?)' : ''} ${filters.dateEnd ? ' AND date(session_date) <= date(?)' : ''}`,
        [tid, ...(filters.dateStart ? [filters.dateStart] : []), ...(filters.dateEnd ? [filters.dateEnd] : [])]
      ).catch(() => ({ c: 0 }));
      const reviewStats = await dbGet(
        'SELECT COUNT(*) as count, AVG(rating) as avg_rating FROM reviews WHERE trainer_id = ? AND (is_flagged = 0 OR is_flagged IS NULL)',
        [tid]
      );
      const balance = await Payment.getTrainerBalance(tid);
      return {
        trainerId: tid,
        totalSessions: sessionsCount?.c ?? 0,
        totalBookings: bookingsCount?.c ?? 0,
        avgRating: reviewStats?.avg_rating != null ? Math.round(parseFloat(reviewStats.avg_rating) * 10) / 10 : null,
        reviewCount: reviewStats?.count ?? 0,
        totalEarnings: balance.totalPaid,
        pendingPayments: balance.pending,
      };
    }));
    const trainerStatsMap = {};
    trainerStats.forEach((s, i) => { trainerStatsMap[trainerIds[i]] = s; });

    // Pets report
    const petsByType = await dbAll(`
      SELECT COALESCE(animal_type, species, 'other') as type, COUNT(*) as count
      FROM pets GROUP BY COALESCE(animal_type, species, 'other') ORDER BY count DESC
    `);
    const breeds = await dbAll(`
      SELECT breed, COUNT(*) as count FROM pets
      WHERE breed IS NOT NULL AND TRIM(breed) != ''
      GROUP BY LOWER(TRIM(breed)) ORDER BY count DESC LIMIT 15
    `);
    const spayNeuter = await dbGet(`
      SELECT
        SUM(CASE WHEN (is_neutered = 1 OR is_spayed = 1) THEN 1 ELSE 0 END) as neutered_count,
        COUNT(*) as total
      FROM pets
    `);
    const ownersWithBookings = await dbAll(`
      SELECT COUNT(DISTINCT owner_id) as active FROM training_sessions
      WHERE owner_id IS NOT NULL AND pet_id IS NOT NULL AND (is_cancelled = 0 OR is_cancelled IS NULL) AND status != 'cancelled'
    `);
    const allPetOwners = await dbGet(
      "SELECT COUNT(DISTINCT id) as c FROM users WHERE role = 'pet_owner'",
      []
    );

    // Bookings report
    const bookingsByStatus = await dbAll(`
      SELECT COALESCE(ts.status, 'scheduled') as status, COUNT(*) as count
      FROM training_sessions ts
      WHERE ts.pet_id IS NOT NULL AND (ts.is_cancelled = 0 OR ts.is_cancelled IS NULL)
      GROUP BY COALESCE(ts.status, 'scheduled')
    `);
    const bookingsByType = await dbAll(`
      SELECT COALESCE(ts.session_type, 'individual') as session_type, COUNT(*) as count
      FROM training_sessions ts
      WHERE ts.pet_id IS NOT NULL AND (ts.is_cancelled = 0 OR ts.is_cancelled IS NULL)
      GROUP BY COALESCE(ts.session_type, 'individual')
    `);
    const repeatCustomers = await dbAll(`
      SELECT owner_id, COUNT(*) as booking_count
      FROM training_sessions
      WHERE owner_id IS NOT NULL AND pet_id IS NOT NULL AND (is_cancelled = 0 OR is_cancelled IS NULL) AND status != 'cancelled'
      GROUP BY owner_id HAVING COUNT(*) > 1
    `);
    const totalBookings = await dbGet(
      "SELECT COUNT(*) as c FROM training_sessions WHERE pet_id IS NOT NULL AND (is_cancelled = 0 OR is_cancelled IS NULL) AND status != 'cancelled'",
      []
    );
    const cancelledCount = await dbGet(
      "SELECT COUNT(*) as c FROM training_sessions WHERE pet_id IS NOT NULL AND (is_cancelled = 1 OR status = 'cancelled')",
      []
    );
    const totalWithCancelled = (totalBookings?.c ?? 0) + (cancelledCount?.c ?? 0);
    const cancellationRate = totalWithCancelled > 0
      ? Math.round(((cancelledCount?.c ?? 0) / totalWithCancelled) * 1000) / 10
      : 0;

    res.json({
      revenue: {
        allTimeTotal: revenueAll.totalCollected,
        allTimePending: revenueAll.pendingFees,
        byDateRange: revenueByDateRange,
        byMonth: revenueByMonth.map(r => ({
          month: r.month,
          collected: Math.round(Number(r.collected) * 100) / 100,
          pending: Math.round(Number(r.pending) * 100) / 100,
        })),
        projectedFees: projected,
        pendingPaymentsList,
        completedPaymentsCount: completedPaymentsCount?.c ?? 0,
      },
      trainers: trainers.map(t => ({
        ...t,
        ...trainerStatsMap[t.id],
      })),
      pets: {
        byType: petsByType,
        topBreeds: breeds,
        spayNeuter: {
          neuteredCount: spayNeuter?.neutered_count ?? 0,
          total: spayNeuter?.total ?? 0,
        },
        activeOwners: ownersWithBookings?.[0]?.active ?? 0,
        totalOwners: allPetOwners?.c ?? 0,
      },
      bookings: {
        byStatus: bookingsByStatus,
        byType: bookingsByType,
        repeatCustomers: repeatCustomers.length,
        repeatCustomersDetail: repeatCustomers,
        totalCompletedScheduled: totalBookings?.c ?? 0,
        totalCancelled: cancelledCount?.c ?? 0,
        cancellationRate,
      },
    });
  } catch (error) {
    console.error('Reports error:', error);
    res.status(500).json({ error: 'Failed to generate reports' });
  }
});

export default router;
