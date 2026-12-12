
document.addEventListener("DOMContentLoaded", () => {

    const db = window.dsmsSupabase;

    const loginForm = document.getElementById("studentLoginForm");
    const studentIdInput = document.getElementById("studentId");
    const studentPinInput = document.getElementById("studentPin");
    const loginButton = document.getElementById("loginButton");
    const message = document.getElementById("message");

    function showMessage(text, type = "error") {
        message.textContent = text;
        message.className = "message " + type;
    }

    if (
        !loginForm ||
        !studentIdInput ||
        !studentPinInput ||
        !loginButton ||
        !message
    ) {
        console.error("Student login HTML elements are missing.");
        return;
    }

    if (!db) {
        showMessage("Database connection is unavailable.", "error");
        loginButton.disabled = true;
        return;
    }

    // UPPERCASE LETTERS ONLY
    studentPinInput.type = "text";
    studentPinInput.autocomplete = "off";
    studentPinInput.setAttribute("pattern", "[A-Z]+");
    studentPinInput.setAttribute(
        "title",
        "Use uppercase letters only."
    );

    studentPinInput.addEventListener("input", () => {
        studentPinInput.value = studentPinInput.value
            .toUpperCase()
            .replace(/[^A-Z]/g, "");
    });

    // READ THE ACTUAL EDGE FUNCTION ERROR
    async function readServerError(error) {

        console.error("Supabase function error:", error);

        if (error && error.context) {

            try {

                const response = error.context;

                if (typeof response.json === "function") {

                    const serverData = await response.clone().json();

                    console.error("Server response:", serverData);

                    if (serverData.message) {
                        return serverData.message;
                    }

                    if (serverData.error) {
                        return serverData.error;
                    }

                    if (serverData.code) {
                        return "Server error code: " + serverData.code;
                    }
                }

            } catch (readError) {
                console.error("Could not read server response:", readError);
            }
        }

        if (
            error &&
            error.message &&
            !error.message.toLowerCase().includes("failed to send")
        ) {
            return error.message;
        }

        return "Unable to reach the results server. Please check your internet connection and try again.";
    }

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const student_id = studentIdInput.value.trim().toUpperCase();
        const pin = studentPinInput.value.trim();

        if (!student_id || !/^[A-Z]+$/.test(pin)) {

            showMessage(
                "Enter your Student ID and uppercase-letter password only.",
                "error"
            );

            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "VERIFYING...";

        showMessage("Verifying your login details...", "status");

        try {

            const { data, error } = await db.functions.invoke(
                "bright-service",
                {
                    body: {
                        action: "student_login",
                        student_id,
                        pin
                    }
                }
            );

            if (error) {
                throw new Error(await readServerError(error));
            }

            if (!data) {
                throw new Error(
                    "The results server returned an empty response."
                );
            }

            if (data.success !== true || !data.student) {

                const code = data.code || "";

                if (code === "RESULT_PENDING_APPROVAL") {
                    throw new Error(
                        "Your result is awaiting approval. Please check again later."
                    );
                }

                if (code === "RESULT_NOT_GENERATED") {
                    throw new Error(
                        "Your result has not yet been generated. Please check again later."
                    );
                }

                if (
                    code === "INVALID_LOGIN" ||
                    code === "INVALID_CREDENTIALS" ||
                    code === "STUDENT_NOT_FOUND"
                ) {
                    throw new Error(
                        "Incorrect Student ID or password. Please check your details."
                    );
                }

                throw new Error(
                    data.message || "Login could not be completed."
                );
            }

            sessionStorage.setItem(
                "dsmsStudent",
                JSON.stringify(data.student)
            );

            sessionStorage.setItem(
                "dsmsStudentResults",
                JSON.stringify(data.results || [])
            );

            showMessage(
                "Login successful. Opening your dashboard...",
                "success"
            );

            window.location.href = "student-dashboard.html";

        } catch (error) {

            console.error("Student login error:", error);

            showMessage(
                error.message || "Login failed. Please try again.",
                "error"
            );

            loginButton.disabled = false;
            loginButton.textContent = "STUDENT LOGIN";
        }

    });

});
