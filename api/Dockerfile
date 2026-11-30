# syntax=docker/dockerfile:1

# Build: SDK completo só nesta etapa.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY src/Authorizer.Api/Authorizer.Api.csproj src/Authorizer.Api/
RUN dotnet restore src/Authorizer.Api/Authorizer.Api.csproj
COPY src/ src/
RUN dotnet publish src/Authorizer.Api/Authorizer.Api.csproj -c Release -o /app --no-restore /p:UseAppHost=false

# Runtime: imagem chiseled (sem shell nem gerenciador de pacotes), usuário não root por padrão.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS runtime
WORKDIR /app
COPY --from=build /app ./
ENV ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_gcServer=1
EXPOSE 8080 8583
USER $APP_UID
ENTRYPOINT ["dotnet", "Authorizer.Api.dll"]
