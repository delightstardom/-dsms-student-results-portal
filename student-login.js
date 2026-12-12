
// ======================================================
// DELIGHT STARDOM MODEL SCHOOL
// STUDENT LOGIN MODULE
// UPDATED VERSION - DECEMBER 2026
// UPPERCASE LETTER PASSWORD
// CLEAR LOGIN AND RESULT STATUS MESSAGES
// ======================================================

document.addEventListener("DOMContentLoaded", () => {

    const db = window.dsmsSupabase;

    const loginForm = document.getElementById("studentLoginForm");
    const studentIdInput = document.getElementById("studentId");
    const studentPinInput = document.getElementById("studentPin");
    const loginButton = document.getElementById("loginButton");
    const message = document.getElementById("message");

    // --------------------------------------------------
    // DISPLAY MESSAGE
    // --------------------------------------------------

    function showMessage(text, type = "error") {
        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;
    }

    // --------------------------------------------------
    // CHECK REQUIRED HTML ELEMENTS
    // --------------------------------------------------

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

    // --------------------------------------------------
    // CHECK SUPABASE CONNECTION
    // --------------------------------------------------

    if (!db) {
        showMessage(
            "Results server connection is unavailable. Please try again later.",
            "error"
        );

        loginButton.disabled = true;
        return;
    }

    // --------------------------------------------------
    // PASSWORD: UPPERCASE LETTERS ONLY
    // --------------------------------------------------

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

    // --------------------------------------------------
    // LOGIN PROCESS
    // --------------------------------------------------

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const student_id = studentIdInput.value
            .trim()
            .toUpperCase();

        const pin = studentPinInput.value.trim();

        // ----------------------------------------------
        // VALIDATE INPUT
        // ----------------------------------------------

        if (!student_id || !/^[A-Z]+$/.test(pin)) {

            showMessage(
                "Enter your Student ID and uppercase-letter password only.",
                "error"
            );

            return;
        }

        // ----------------------------------------------
        // PREVENT MULTIPLE LOGIN REQUESTS
        // ----------------------------------------------

        loginButton.disabled = true;
        loginButton.textContent = "VERIFYING...";

        showMessage(
            "Verifying your login details...",
            "status"
        );

        try {

            // ------------------------------------------
            // CALL LOGIN EDGE FUNCTION
            // ------------------------------------------

            const { data, error } = await db.functions.invoke(
                "bright-service",
                {
                    body: {
                        action: "student_login",
                        student_id: student_id,
                        pin: pin
                    }
                }
            );

            // ------------------------------------------
            // SERVER / NETWORK ERROR
            // ------------------------------------------

            if (error) {

                console.error("Bright-service error:", error);

                throw new Error(
                    "Unable to contact the results server. Please check your internet connection and try again."
                );
            }

            // ------------------------------------------
            // CHECK RESPONSE
            // ------------------------------------------

            if (!data) {

                throw new Error(
                    "The results server returned an empty response. Please try again."
                );
            }

            // ------------------------------------------
            // HANDLE LOGIN AND RESULT STATUS
            // ------------------------------------------

            if (data.success !== true || !data.student) {

                const code = data.code || "";

                let errorMessage = data.message || "";

                if (code === "RESULT_PENDING_APPROVAL") {

                    errorMessage =
                        "Your result is awaiting approval. Please check again later.";

                } else if (code === "RESULT_NOT_GENERATED") {

                    errorMessage =
                        "Your result has not yet been generated. Please check again later.";

                } else if (
                    code === "INVALID_LOGIN" ||
                    code === "INVALID_CREDENTIALS" ||
                    code === "STUDENT_NOT_FOUND"
                ) {

                    errorMessage =
                        "Incorrect Student ID or password. Please check your details.";

                } else if (!errorMessage) {

                    errorMessage =
                        "Login could not be completed. Please try again.";

                }

                throw new Error(errorMessage);
            }

            // ------------------------------------------
            // SAVE STUDENT SESSION
            // ------------------------------------------

            sessionStorage.setItem(
                "dsmsStudent",
                JSON.stringify(data.student)
            );

            sessionStorage.setItem(
                "dsmsStudentResults",
                JSON.stringify(data.results || [])
            );

            // ------------------------------------------
            // SUCCESS
            // ------------------------------------------

            showMessage(
                "Login successful. Opening your dashboard...",
                "success"
            );

            window.location.href = "student-dashboard.html";

        } catch (error) {

            // ------------------------------------------
            // DISPLAY ERROR
            // ------------------------------------------

            console.error("Student login error:", error);

            showMessage(
                error.message || "Login failed. Please try again.",
                "error"
            );

            // ------------------------------------------
            // ENABLE LOGIN BUTTON AGAIN
            // ------------------------------------------

            loginButton.disabled = false;
            loginButton.textContent = "STUDENT LOGIN";

        }

    });

});
