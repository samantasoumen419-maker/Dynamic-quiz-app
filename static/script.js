
const screens = ["start-screen", "loading-screen", "quiz-screen", "result-screen"];

let difficulty = "easy";
let quizId = "";
let questions = [];
let currentIndex = 0;
let timeLeft = 30;
let timer;
let score = 0;
let correctCount = 0;
let answered = false;

// Show screen
function showScreen(id) {
    screens.forEach(s => document.getElementById(s).classList.add("hidden"));
    document.getElementById(id).classList.remove("hidden");
}

// Show error
function showError(message) {
    const box = document.getElementById("error");
    box.textContent = message;
    box.classList.remove("hidden");
}

// API request
async function sendRequest(url, body) {
    const res = await fetch(url, body ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    } : {});

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
}

// Select difficulty
document.querySelectorAll(".diff").forEach(btn => {
    btn.addEventListener("click", function () {
        document.querySelectorAll(".diff").forEach(b => b.classList.remove("active"));
        this.classList.add("active");
        difficulty = this.dataset.value;
    });
});

// Start quiz
async function startQuiz() {
    const topic = document.getElementById("topic").value.trim();
    document.getElementById("error").classList.add("hidden");

    if (!topic) return showError("Please enter a topic.");

    showScreen("loading-screen");

    try {
        const data = await sendRequest("/api/quiz", {
            topic: topic,
            difficulty: difficulty,
            count: 5
        });

        quizId = data.quiz_id;
        questions = data.questions;
        currentIndex = 0;
        score = 0;
        correctCount = 0;

        if (!questions || questions.length !== 5)
            throw new Error("Five questions required.");

        showScreen("quiz-screen");
        loadQuestion();

    } catch (e) {
        showScreen("start-screen");
        showError(e.message);
    }
}

// Load question
function loadQuestion() {
    clearInterval(timer);
    answered = false;

    const q = questions[currentIndex];

    document.getElementById("question").textContent = q.question;
    document.getElementById("progress").textContent = `Question ${currentIndex + 1} / 5`;
    document.getElementById("score").textContent = "Score: " + score;
    document.getElementById("bar-fill").style.width = ((currentIndex + 1) * 20) + "%";
    document.getElementById("explanation").textContent = "";
    document.getElementById("next-btn").classList.add("hidden");

    const box = document.getElementById("options");
    box.innerHTML = "";

    q.options.forEach((option, i) => {
        const btn = document.createElement("button");
        btn.className = "option";
        btn.textContent = option;
        btn.onclick = () => submitAnswer(i);
        box.appendChild(btn);
    });

    timeLeft = difficulty === "easy" ? 30 : difficulty === "medium" ? 20 : 15;
    updateTimer();

    timer = setInterval(() => {
        timeLeft--;
        updateTimer();
        if (timeLeft <= 0) submitAnswer(-1);
    }, 1000);
}

// Update timer
function updateTimer() {
    document.getElementById("timer").textContent = timeLeft + " Sec";
    document.getElementById("timer").classList.toggle("low", timeLeft <= 5);
}

// Submit answer
async function submitAnswer(choice) {
    if (answered) return;
    answered = true;
    clearInterval(timer);

    const buttons = document.querySelectorAll(".option");
    buttons.forEach(btn => btn.disabled = true);

    try {
        const data = await sendRequest("/api/answer", {
            quiz_id: quizId,
            index: currentIndex,
            choice: choice,
            time_left: timeLeft
        });

        score = data.score;
        if (data.correct) correctCount++;

        document.getElementById("score").textContent = "Score: " + score;

        if (Number.isInteger(data.correct_index))
            buttons[data.correct_index].classList.add("correct");

        if (choice >= 0 && !data.correct)
            buttons[choice].classList.add("wrong");

        document.getElementById("explanation").textContent = data.explanation || "";

        const next = document.getElementById("next-btn");
        next.textContent = currentIndex === 4 ? "See Result" : "Next Question";
        next.classList.remove("hidden");

    } catch (e) {
        answered = false;
        showError(e.message);
        buttons.forEach(btn => btn.disabled = false);
    }
}

// Show result
async function showResult() {
    try {
        const data = await sendRequest(`/api/result?quiz_id=${encodeURIComponent(quizId)}`);

        document.getElementById("final-score").textContent = data.score;
        document.getElementById("summary").textContent =
            `You answered ${data.correct_count} out of 5 correctly.`;

        showScreen("result-screen");

    } catch (e) {
        showError(e.message);
    }
}

// Next question
function nextQuestion() {
    if (!answered) return;

    currentIndex++;

    if (currentIndex < questions.length) {
        loadQuestion();
    } else {
        showResult();
    }
}

// Restart quiz
function restartQuiz() {
    clearInterval(timer);
    quizId = "";
    questions = [];
    currentIndex = 0;
    score = 0;
    correctCount = 0;

    document.getElementById("topic").value = "";
    document.getElementById("error").classList.add("hidden");
    showScreen("start-screen");
}

// Button events
document.getElementById("start-btn").addEventListener("click", startQuiz);
document.getElementById("next-btn").addEventListener("click", nextQuestion);
document.getElementById("restart-btn").addEventListener("click", restartQuiz);