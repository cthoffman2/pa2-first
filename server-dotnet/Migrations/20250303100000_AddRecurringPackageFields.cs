using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ServerApi.Migrations
{
    [Migration("20250303100000_AddRecurringPackageFields")]
    public partial class AddRecurringPackageFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "start_date",
                table: "training_sessions",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "end_date",
                table: "training_sessions",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "weeks_duration",
                table: "training_sessions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "sessions_per_week",
                table: "training_sessions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "recurring_schedule",
                table: "training_sessions",
                type: "varchar(500)",
                maxLength: 500,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "start_date", table: "training_sessions");
            migrationBuilder.DropColumn(name: "end_date", table: "training_sessions");
            migrationBuilder.DropColumn(name: "weeks_duration", table: "training_sessions");
            migrationBuilder.DropColumn(name: "sessions_per_week", table: "training_sessions");
            migrationBuilder.DropColumn(name: "recurring_schedule", table: "training_sessions");
        }
    }
}
