using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using backend.Data;

#nullable disable

namespace backend.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20261130120000_NotificationLinkUrl")]
    public partial class NotificationLinkUrl : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF COL_LENGTH('Notifications', 'LinkUrl') IS NULL
                    ALTER TABLE Notifications ADD LinkUrl nvarchar(max) NULL;
                """);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF COL_LENGTH('Notifications', 'LinkUrl') IS NOT NULL
                    ALTER TABLE Notifications DROP COLUMN LinkUrl;
                """);
        }
    }
}
