"""Tests for the quiz: reading the model's reply, choosing passages, and the endpoint."""

from __future__ import annotations

import asyncio
import json
from unittest import mock

import pytest
from fastapi import HTTPException

from serverless.backend import index as backend


def _question(**overrides: object) -> dict[str, object]:
    question: dict[str, object] = {
        "question": "What is a moat?",
        "options": ["A", "B", "C", "D"],
        "answer": 2,
        "explanation": "Because.",
        "source": "notes.pdf",
    }
    return {**question, **overrides}


def test_parse_quiz_reads_plain_json() -> None:
    """A clean reply gives its questions."""
    reply = json.dumps({"questions": [_question(), _question(answer=0)]})

    questions = backend.parse_quiz(reply)

    assert [q["answer"] for q in questions] == [2, 0]
    assert questions[0]["source"] == "notes.pdf"


def test_parse_quiz_reads_json_in_a_code_fence() -> None:
    """Models often wrap JSON in a fence and a sentence: still readable."""
    reply = "Here you go:\n```json\n" + json.dumps({"questions": [_question()]}) + "\n```"

    assert len(backend.parse_quiz(reply)) == 1


@pytest.mark.parametrize("reply", ["", "no json here", "{not json}", "[]", '{"questions": 3}'])
def test_parse_quiz_gives_nothing_for_unreadable_replies(reply: str) -> None:
    """Replies that aren't a quiz give an empty list, never an error."""
    assert backend.parse_quiz(reply) == []


@pytest.mark.parametrize(
    "bad",
    [
        _question(options=["A", "B", "C"]),  # too few options
        _question(options=["A", "B", "C", ""]),  # an empty option
        _question(answer=4),  # no such option
        _question(answer=-1),
        _question(answer="2"),  # not a number
        _question(answer=True),  # a boolean is not a position
        _question(question="  "),
    ],
)
def test_parse_quiz_drops_malformed_questions(bad: dict[str, object]) -> None:
    """A malformed question is dropped; well-formed neighbours stay."""
    reply = json.dumps({"questions": [bad, _question()]})

    assert len(backend.parse_quiz(reply)) == 1


def test_parse_quiz_keeps_at_most_five() -> None:
    """A model that writes more than five questions is cut to five."""
    reply = json.dumps({"questions": [_question() for _ in range(8)]})

    assert len(backend.parse_quiz(reply)) == backend.QUIZ_QUESTIONS


def test_pick_quiz_passages_skips_empty_text_and_caps_the_count() -> None:
    """Only passages with text are used, and no more than the quiz reads."""
    similar = [{"text": f"passage {i}", "filename": "a.pdf"} for i in range(30)]
    similar.append({"text": "   ", "filename": "blank.pdf"})

    picked = backend.pick_quiz_passages(similar)

    assert len(picked) == backend.QUIZ_PASSAGES
    assert all(c["text"].strip() for c in picked)


def test_quiz_with_nothing_ticked_is_a_clear_400() -> None:
    """Unticking every document says so, and searches nothing."""
    with mock.patch.object(backend, "generate_embedding") as embed:
        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(backend.quiz(backend.QuizRequest(document_ids=[])))

    assert exc_info.value.status_code == 400
    embed.assert_not_called()


def test_quiz_searches_only_the_ticked_documents() -> None:
    """The ticked document IDs reach Pinecone, and the questions come back."""
    similar = [{"text": "Moats protect profits.", "filename": "notes.pdf"}]
    questions = [_question()]

    with (
        mock.patch.object(backend, "generate_embedding", return_value=[0.1]),
        mock.patch.object(backend, "query_similar", return_value=similar) as query,
        mock.patch.object(backend, "generate_quiz", return_value=questions),
    ):
        response = asyncio.run(backend.quiz(backend.QuizRequest(document_ids=["doc1"])))

    assert query.call_args.kwargs["document_ids"] == ["doc1"]
    assert response.questions[0].answer == 2


def test_quiz_with_no_text_is_a_clear_400() -> None:
    """Documents that hold no text can't be quizzed."""
    with (
        mock.patch.object(backend, "generate_embedding", return_value=[0.1]),
        mock.patch.object(backend, "query_similar", return_value=[]),
    ):
        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(backend.quiz(backend.QuizRequest()))

    assert exc_info.value.status_code == 400


def test_quiz_the_model_cannot_write_is_a_clean_502() -> None:
    """An unreadable model reply asks the student to try again."""
    similar = [{"text": "Moats protect profits.", "filename": "notes.pdf"}]

    with (
        mock.patch.object(backend, "generate_embedding", return_value=[0.1]),
        mock.patch.object(backend, "query_similar", return_value=similar),
        mock.patch.object(backend, "generate_quiz", return_value=[]),
    ):
        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(backend.quiz(backend.QuizRequest()))

    assert exc_info.value.status_code == 502


def test_quiz_error_returns_clean_detail() -> None:
    """An internal failure yields a generic 500 with no internal details."""
    with mock.patch.object(
        backend, "generate_embedding", side_effect=RuntimeError("secret-internal-error")
    ):
        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(backend.quiz(backend.QuizRequest()))

    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == "Failed to generate a quiz."
