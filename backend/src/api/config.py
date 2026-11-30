from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    
    spotify_client_id: str
    spotify_client_secret: str
    spotify_refresh_token: str = ""  

    # Signs the /tools login tokens. Make one with: python -c "import secrets; print(secrets.token_urlsafe(48))"
    # Changing it logs everyone out.
    auth_secret: str = Field(min_length=32)
    # The Docker image sets this to the /data volume, so accounts survive a redeploy
    database_url: str = "sqlite+aiosqlite:///./app.db"


settings = Settings()
