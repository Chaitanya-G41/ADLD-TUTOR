"""Validate approved content before publication; never expose answer keys."""
import json
from pathlib import Path
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator


class Question(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: str = Field(pattern=r'^U[1-5]-[A-Z0-9-]+$')
    topic: str = Field(min_length=1, max_length=120)
    stem: str = Field(min_length=1, max_length=4000)
    kind: Literal['binary', 'hex', 'numeric', 'choice', 'trace']
    expected: str | list[str]
    difficulty: int = Field(ge=1, le=3)
    co: Literal['CO1', 'CO2', 'CO3', 'CO4', 'CO5']
    hints: list[str] = Field(min_length=4, max_length=4)
    status: Literal['draft', 'published'] = 'draft'
    ai_generated: bool = False
    version: int = Field(default=1, ge=1)

    @model_validator(mode='after')
    def check_answer(self):
        from grading import grade
        if not grade(self.kind, self.expected, self.expected)['correct']:
            raise ValueError('Answer specification is invalid')
        if any(not hint.strip() for hint in self.hints):
            raise ValueError('All four authored hints are required')
        return self


def load_questions(path: Path):
    questions = [Question.model_validate(item) for item in json.loads(path.read_text(encoding='utf-8'))]
    if len({q.id for q in questions}) != len(questions):
        raise ValueError('Duplicate question IDs')
    return questions


def public_question(question: Question):
    data = question.model_dump(exclude={'expected', 'hints'})
    if (
        question.kind == 'choice'
        and isinstance(question.expected, str)
        and question.expected.strip().lower() in {'true', 'false'}
    ):
        data['choices'] = ['True', 'False']
    return data
