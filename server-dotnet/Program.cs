using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using ServerApi.Data;
using ServerApi.Models;
using System.Data;
using System.Text;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
    });
builder.Services.AddAuthorization();

// JWT auth config
var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtKey = jwtSection.GetValue<string>("Key") ?? throw new InvalidOperationException("Jwt:Key is required");
var jwtIssuer = jwtSection.GetValue<string>("Issuer") ?? "PetTrainingApi";
var jwtAudience = jwtSection.GetValue<string>("Audience") ?? "PetTrainingApi";
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));

builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = signingKey,
            ClockSkew = TimeSpan.FromMinutes(2)
        };
    });

// Allow the React dev server to call this API
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins("http://localhost:3000")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
                       ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseMySql(connectionString, ServerVersion.AutoDetect(connectionString)));

var app = builder.Build();

// Ensure schema exists, add recurring package columns if missing, and seed default admin user
using (var scope = app.Services.CreateScope())
{
    var scopedDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    scopedDb.Database.EnsureCreated();

    // Add recurring package columns if they don't exist (so EF model matches DB; avoids "Unknown column" on all queries)
    try
    {
        var conn = scopedDb.Database.GetDbConnection();
        if (conn.State != ConnectionState.Open) conn.Open();

        static bool ColumnExists(IDbConnection c, string table, string column)
        {
            using var cmd = c.CreateCommand();
            cmd.CommandText = @"
SELECT COUNT(*)
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = @table
  AND column_name = @col;";
            var pTable = cmd.CreateParameter();
            pTable.ParameterName = "@table";
            pTable.Value = table;
            cmd.Parameters.Add(pTable);
            var pCol = cmd.CreateParameter();
            pCol.ParameterName = "@col";
            pCol.Value = column;
            cmd.Parameters.Add(pCol);
            var result = cmd.ExecuteScalar();
            return Convert.ToInt32(result) > 0;
        }

        void EnsureColumn(string table, string column, string ddl)
        {
            if (ColumnExists(conn, table, column)) return;
            scopedDb.Database.ExecuteSqlRaw(ddl);
        }

        EnsureColumn("training_sessions", "start_date", "ALTER TABLE training_sessions ADD COLUMN start_date datetime(6) NULL");
        EnsureColumn("training_sessions", "end_date", "ALTER TABLE training_sessions ADD COLUMN end_date datetime(6) NULL");
        EnsureColumn("training_sessions", "weeks_duration", "ALTER TABLE training_sessions ADD COLUMN weeks_duration int NULL");
        EnsureColumn("training_sessions", "sessions_per_week", "ALTER TABLE training_sessions ADD COLUMN sessions_per_week int NULL");
        EnsureColumn("training_sessions", "recurring_schedule", "ALTER TABLE training_sessions ADD COLUMN recurring_schedule varchar(500) NULL");
        EnsureColumn("pets", "is_vaccinated", "ALTER TABLE pets ADD COLUMN is_vaccinated tinyint(1) NOT NULL DEFAULT 0");
    }
    catch
    {
        // If schema patching fails (permissions, etc.), app can still start; individual endpoints may fail until DB updated.
    }

    if (!scopedDb.Users.Any(u => u.Email == "admin@petraining.com"))
    {
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("admin123");
        var admin = new User
        {
            Email = "admin@petraining.com",
            PasswordHash = passwordHash,
            Role = "admin",
            Name = "Admin User",
            CreatedAt = DateTime.UtcNow
        };

        scopedDb.Users.Add(admin);
        scopedDb.SaveChanges();
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseCors();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
