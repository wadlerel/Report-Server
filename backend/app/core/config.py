from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    POSTGRES_USER: str = "reportuser"
    POSTGRES_PASSWORD: str = "reportpassword"
    POSTGRES_DB: str = "reportdb"
    POSTGRES_HOST: str = "postgres"
    POSTGRES_PORT: int = 5432

    # Redis / Celery
    REDIS_URL: str = "redis://redis:6379/0"

    # JWT
    SECRET_KEY: str = "change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Docker sandbox
    SANDBOX_IMAGE: str = "report-sandbox:latest"

    # Reports volume — container-side path
    REPORTS_BASE_PATH: str = "/reports"

    # Reports volume — host-side path (passed to Docker daemon for bind mounts)
    # Must match the left side of the volume mapping in docker-compose.yml
    REPORTS_HOST_PATH: str = "/reports"

    # Datasource password encryption (Fernet key)
    ENCRYPTION_KEY: str = "change-me-to-a-fernet-key"

    @property
    def DATABASE_URL(self) -> str:
        return (
            f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )


settings = Settings()
