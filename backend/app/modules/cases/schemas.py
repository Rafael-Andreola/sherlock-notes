from pydantic import BaseModel, Field, field_validator


class CreateCaseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Informe o nome do caso")
        return value


class CaseResponse(BaseModel):
    id: str
    name: str
    status: str
    icon: str | None
    clue_count: int
    last_activity_at: str
