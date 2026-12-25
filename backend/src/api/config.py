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

    # Lets the site dashboard (/tools/site) save content as commits. A fine-grained token with
    # "Contents: Read and write" on this repo only. Leave empty to turn the dashboard's saving off.
    github_token: str = ""
    github_repo: str = "marrazy/arrazy"
    github_branch: str = "main"


settings = Settings()
