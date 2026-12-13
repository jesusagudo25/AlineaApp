START TRANSACTION;
ALTER TABLE "CATEGORIES" ADD "ColorKey" character varying(30);

ALTER TABLE "CATEGORIES" ADD "IconKey" character varying(30);

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261213015733_CategoryAppearance', '10.0.15');

COMMIT;

