using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ServerApi.Models;

[Table("training_sessions")]
public class TrainingSession
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("pet_id")]
    public int? PetId { get; set; }

    [Column("trainer_id")]
    public int TrainerId { get; set; }

    [Column("owner_id")]
    public int? OwnerId { get; set; }

    [Column("session_date")]
    public DateTime SessionDate { get; set; }

    [Column("duration_minutes")]
    public int? DurationMinutes { get; set; }

    [Column("status")]
    public string? Status { get; set; }

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("min_participants")]
    public int? MinParticipants { get; set; }

    [Column("current_participants")]
    public int? CurrentParticipants { get; set; }

    [Column("is_cancelled")]
    public bool? IsCancelled { get; set; }

    [Column("session_type")]
    public string? SessionType { get; set; }

    [Column("capacity")]
    public int? Capacity { get; set; }

    [Column("price")]
    public decimal? Price { get; set; }

    [Column("allowed_animal_types")]
    public string? AllowedAnimalTypes { get; set; }

    [Column("allowed_breeds")]
    public string? AllowedBreeds { get; set; }

    [Column("spay_neuter_required")]
    public bool? SpayNeuterRequired { get; set; }

    [Column("platform_fee_percent")]
    public decimal? PlatformFeePercent { get; set; }

    [Column("cancellation_reason")]
    public string? CancellationReason { get; set; }

    [Column("start_date")]
    public DateTime? StartDate { get; set; }

    [Column("end_date")]
    public DateTime? EndDate { get; set; }

    [Column("weeks_duration")]
    public int? WeeksDuration { get; set; }

    [Column("sessions_per_week")]
    public int? SessionsPerWeek { get; set; }

    [Column("recurring_schedule")]
    public string? RecurringSchedule { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; }
}


