FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0.405@sha256:aff8e56307cc2389d1b07d60a2d9512402361d445be6e24630e1edf89ae50bcd AS source
WORKDIR /src
COPY global.json ./
COPY backend/ backend/
COPY tests/ tests/

FROM source AS tests
RUN dotnet restore tests/Alinea.Api.Tests/Alinea.Api.Tests.csproj --locked-mode
ENTRYPOINT ["dotnet", "test", "tests/Alinea.Api.Tests/Alinea.Api.Tests.csproj", "--no-restore", "--logger", "console;verbosity=normal"]

FROM source AS build
RUN dotnet restore backend/Alinea.Api/Alinea.Api.csproj --locked-mode
RUN dotnet publish backend/Alinea.Api/Alinea.Api.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16@sha256:e4f02c02f087efd118ac2d279306df7ef2c686945dd9e42e53a5666564830cd7 AS runtime
WORKDIR /app
COPY --from=build /out .
COPY infra/production/scripts/probe-api.sh /usr/local/bin/alinea-probe
RUN mkdir /app/keys && chown $APP_UID /app/keys && chmod 700 /app/keys
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Alinea.Api.dll"]
