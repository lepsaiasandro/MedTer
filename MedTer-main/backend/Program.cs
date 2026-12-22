using System.Text;
using backend.Data;
using backend.Hubs;
using backend.Models;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient("google-translate", client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
    client.DefaultRequestHeaders.UserAgent.ParseAdd(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
});
builder.Services.AddSingleton<backend.Services.GoogleTranslateService>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "MedTer API", Version = "v1" });

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "შეიყვანე მხოლოდ JWT ტოკენი (login-ის შემდეგ დაბრუნებული)."
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

// Database is optional. With no SQL connection string the site uses a local SQLite file
// so it can still start. Azure App Service keeps that file under /home.
var sqlConnection = builder.Configuration.GetConnectionString("Default");
if (string.IsNullOrWhiteSpace(sqlConnection))
{
    var sqliteFile = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("WEBSITE_SITE_NAME"))
        ? Path.Combine(Environment.GetEnvironmentVariable("HOME") ?? "/home", "medter.db")
        : "medter.db";
    sqlConnection = $"Data Source={sqliteFile}";
}
var useSqlite = sqlConnection.Contains("Data Source=", StringComparison.OrdinalIgnoreCase)
    || sqlConnection.Contains("DataSource=", StringComparison.OrdinalIgnoreCase);
var usePostgres = !useSqlite && IsPostgresConnection(sqlConnection);
builder.Services.AddDbContext<AppDbContext>(opt =>
{
    if (useSqlite)
        opt.UseSqlite(sqlConnection);
    else if (usePostgres)
        opt.UseNpgsql(sqlConnection);
    else
        opt.UseSqlServer(sqlConnection);
});

// Identity
builder.Services.AddIdentity<ApplicationUser, IdentityRole>(opt =>
    {
        opt.Password.RequireNonAlphanumeric = false;
        opt.Password.RequireUppercase = false;
        opt.Password.RequiredLength = 6;
        opt.User.RequireUniqueEmail = true;
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddDefaultTokenProviders();

// JWT auth — Key/Issuer/Audience from config or Azure App Settings (Jwt__Key, etc.)
var jwt = builder.Configuration.GetSection("Jwt");
var jwtKey = jwt["Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
    throw new InvalidOperationException("Jwt:Key is not configured. Set Jwt__Key in Azure App Settings.");
builder.Services.AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwt["Issuer"],
            ValidAudience = jwt["Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/chat"))
                    context.Token = accessToken;
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSignalR();
builder.Services.AddScoped<backend.Services.TokenService>();
builder.Services.Configure<backend.Services.StripeOptions>(
    builder.Configuration.GetSection(backend.Services.StripeOptions.SectionName));
// Development: allow fake subscribe unless explicitly disabled in config
builder.Services.PostConfigure<backend.Services.StripeOptions>(opt =>
{
    if (builder.Environment.IsDevelopment() && !builder.Configuration.GetSection("Stripe").Exists())
        opt.AllowFakeSubscribe = true;
    else if (builder.Environment.IsDevelopment()
             && !builder.Configuration.GetValue<bool?>("Stripe:AllowFakeSubscribe").HasValue)
        opt.AllowFakeSubscribe = true;
});

if (!string.IsNullOrWhiteSpace(builder.Configuration["Email:Smtp:Host"]))
    builder.Services.AddScoped<backend.Services.IEmailSender, backend.Services.SmtpEmailSender>();
else if (builder.Environment.IsDevelopment())
    // Local only: logs the message; registration still returns DevCode in the API response.
    builder.Services.AddScoped<backend.Services.IEmailSender, backend.Services.DevEmailSender>();
else
    // Production without SMTP must fail loudly — otherwise codes are never delivered.
    builder.Services.AddScoped<backend.Services.IEmailSender, backend.Services.UnconfiguredEmailSender>();

// CORS only needed for local Vite; production SPA is same-origin from wwwroot
builder.Services.AddCors(opt =>
    opt.AddPolicy("frontend", p => p
        .WithOrigins(
            "http://localhost:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5173",
            "http://127.0.0.1:5174")
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials()));

// Azure App Service / reverse proxy: honor X-Forwarded-* headers
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

if (!app.Environment.IsDevelopment() && string.IsNullOrWhiteSpace(app.Configuration["Email:Smtp:Host"]))
    app.Logger.LogWarning(
        "Email:Smtp:Host is not set. Verification codes are NOT emailed, so new accounts cannot finish registration.");

app.UseForwardedHeaders();

try
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    // SQL Server migrations are not compatible with SQLite or PostgreSQL — create schema from the model instead.
    if (db.Database.IsSqlite() || db.Database.IsNpgsql())
        db.Database.EnsureCreated();
    else
    {
        try
        {
            db.Database.Migrate();
        }
        catch (Exception ex)
        {
            app.Logger.LogError(ex, "Database migration failed. Missing columns will be added in place.");
        }
    }

    // EnsureCreated never alters an existing SQLite file. Without this, login
    // queries columns that are not there and every account returns 500.
    await SchemaRepair.EnsureApplicationUserColumnsAsync(db, app.Logger);

    // Development always seeds demo data. Production: set Seed__Demo=true in Azure App Settings.
    var seedDemo = app.Environment.IsDevelopment()
        || app.Configuration.GetValue("Seed:Demo", false);
    await backend.Data.DbSeeder.SeedAsync(scope.ServiceProvider, seedDemo: seedDemo);
}
catch (Exception ex)
{
    app.Logger.LogError(ex, "Database initialization failed. The site will keep running without it.");
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "MedTer API v1"));
}

if (!app.Environment.IsDevelopment())
    app.UseHttpsRedirection();

app.UseDefaultFiles();
app.UseStaticFiles();

if (app.Environment.IsDevelopment())
    app.UseCors("frontend");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapFallbackToFile("index.html");

app.Run();

static bool IsPostgresConnection(string connection)
{
    return connection.Contains("postgres", StringComparison.OrdinalIgnoreCase)
        || connection.Contains("Ssl Mode=", StringComparison.OrdinalIgnoreCase)
        || connection.Contains("SSL Mode=", StringComparison.OrdinalIgnoreCase)
        || connection.Contains("Port=5432", StringComparison.OrdinalIgnoreCase);
}
