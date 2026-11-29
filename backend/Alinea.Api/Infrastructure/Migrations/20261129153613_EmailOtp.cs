using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alinea.Api.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class EmailOtp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AuthorizedEmail",
                table: "TELEFONOS_PERMITIDOS",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "EmailRevision",
                table: "TELEFONOS_PERMITIDOS",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Channel",
                table: "OTP_CHALLENGES",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "Sms");

            migrationBuilder.AddColumn<Guid>(
                name: "EmailRevision",
                table: "OTP_CHALLENGES",
                type: "uuid",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AuthorizedEmail",
                table: "TELEFONOS_PERMITIDOS");

            migrationBuilder.DropColumn(
                name: "EmailRevision",
                table: "TELEFONOS_PERMITIDOS");

            migrationBuilder.DropColumn(
                name: "Channel",
                table: "OTP_CHALLENGES");

            migrationBuilder.DropColumn(
                name: "EmailRevision",
                table: "OTP_CHALLENGES");
        }
    }
}

