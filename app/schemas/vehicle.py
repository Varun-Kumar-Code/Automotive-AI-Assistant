import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class VehicleCreate(BaseModel):
    make: str = Field(min_length=1, max_length=100)
    model: str = Field(min_length=1, max_length=100)
    year: int = Field(ge=1886, le=2100)
    vin: str | None = Field(default=None, max_length=32)
    nickname: str | None = Field(default=None, max_length=100)


class VehicleUpdate(BaseModel):
    make: str | None = Field(default=None, min_length=1, max_length=100)
    model: str | None = Field(default=None, min_length=1, max_length=100)
    year: int | None = Field(default=None, ge=1886, le=2100)
    vin: str | None = Field(default=None, max_length=32)
    nickname: str | None = Field(default=None, max_length=100)


class VehicleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
    make: str
    model: str
    year: int
    vin: str | None
    nickname: str | None
    created_at: datetime
    updated_at: datetime
