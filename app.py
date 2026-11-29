
import os
import json
import uuid
import random

from dotenv import load_dotenv
from flask import Flask, render_template, request, jsonify
from groq import Groq

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

app = Flask(__name__)
client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

DIFFICULTY = {
    "easy": {"time": 30, "points": 10},
    "medium": {"time": 20, "points": 20},
    "hard": {"time": 15, "points": 30}
}

QUIZZES = {}

ANGLES = [
    "real-world applications",
    "history and origins",
    "important facts",
    "key terminology",
    "practical examples"
]


def build_prompt(topic, difficulty):

    angles = ", ".join(random.sample(ANGLES, 3))

    return f"""
Create exactly 5 MCQ questions about {topic}.
Difficulty: {difficulty}.
Focus: {angles}.

Each question must have 4 options and one correct answer.

Return JSON only:

{{
 "questions": [
  {{
   "question": "Question",
   "options": ["A", "B", "C", "D"],
   "answer_index": 0,
   "explanation": "Short explanation"
  }}
 ]
}}
"""


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/quiz", methods=["POST"])
def create_quiz():

    data = request.get_json()

    topic = data.get("topic", "").strip()
    difficulty = data.get("difficulty", "easy")

    if not topic:
        return jsonify(error="Enter a topic"), 400

    if difficulty not in DIFFICULTY:
        return jsonify(error="Invalid difficulty"), 400

    if not client:
        return jsonify(error="API key is missing"), 500

    try:

        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": "Generate quiz questions in JSON."},
                {"role": "user", "content": build_prompt(topic, difficulty)}
            ],
            temperature=1.0,
            response_format={"type": "json_object"}
        )

        result = json.loads(response.choices[0].message.content)
        questions = result["questions"]

        if len(questions) != 5:
            raise ValueError("Five questions required")

        for q in questions:
            if (
                len(q["options"]) != 4
                or q["answer_index"] not in range(4)
            ):
                raise ValueError("Invalid question format")

    except Exception as e:
        return jsonify(error=str(e)), 500

    quiz_id = uuid.uuid4().hex

    QUIZZES[quiz_id] = {
        "questions": questions,
        "difficulty": difficulty,
        "topic": topic,
        "answered": set(),
        "score": 0,
        "correct_count": 0
    }

    return jsonify(
        quiz_id=quiz_id,
        topic=topic,
        difficulty=difficulty,
        time_per_question=DIFFICULTY[difficulty]["time"],
        questions=[
            {
                "question": q["question"],
                "options": q["options"]
            }
            for q in questions
        ]
    )


@app.route("/api/answer", methods=["POST"])
def check_answer():

    data = request.get_json()
    quiz = QUIZZES.get(data.get("quiz_id"))

    if not quiz:
        return jsonify(error="Quiz not found"), 404

    index = int(data.get("index", -1))
    choice = int(data.get("choice", -1))
    time_left = max(0, float(data.get("time_left", 0)))

    if index not in range(5) or choice not in (-1, 0, 1, 2, 3):
        return jsonify(error="Invalid answer"), 400

    if index in quiz["answered"]:
        return jsonify(error="Already answered"), 400

    quiz["answered"].add(index)

    q = quiz["questions"][index]
    rules = DIFFICULTY[quiz["difficulty"]]

    correct = choice == q["answer_index"] and time_left > 0
    points = 0

    if correct:
        bonus = round(
            rules["points"] * 0.5 *
            min(time_left / rules["time"], 1)
        )
        points = rules["points"] + bonus
        quiz["score"] += points
        quiz["correct_count"] += 1

    return jsonify(
        correct=correct,
        correct_index=q["answer_index"],
        explanation=q.get("explanation", ""),
        points=points,
        score=quiz["score"]
    )


@app.route("/api/result")
def result():

    quiz = QUIZZES.get(request.args.get("quiz_id"))

    if not quiz:
        return jsonify(error="Quiz not found"), 404

    if len(quiz["answered"]) != 5:
        return jsonify(error="Complete the quiz first"), 400

    return jsonify(
        score=quiz["score"],
        correct_count=quiz["correct_count"],
        total=5,
        topic=quiz["topic"],
        difficulty=quiz["difficulty"]
    )


if __name__ == "__main__":
    app.run(debug=True)