# Stage 1: Restore & Build (.NET 9 SDK)
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

# Copy csproj and restore first for layer caching (Render Root Directory = LedgerAI.Api)
COPY LedgerAI.Api.csproj ./
RUN dotnet restore LedgerAI.Api.csproj

# Copy remaining source and publish Release
COPY . ./
RUN dotnet publish LedgerAI.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: Runtime (.NET 9 ASP.NET Core)
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish ./

# Bind Kestrel to Render's injected PORT (defaults to 8080 locally)
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet LedgerAI.Api.dll"]
