
document.addEventListener("DOMContentLoaded", function () {

    // ==========================================
    // DSMS STUDENT DASHBOARD
    // RESULTS LOAD ONLY WHEN CHECK RESULT IS CLICKED
    // ==========================================

    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const reportCard = $("reportCard");
    const resultTable = $("resultTable");
    const message = $("message");

    const checkResultButton = $("checkResultButton");
    const backToHomeButton = $("backToHomeButton");
    const logoutButton = $("logoutButton");
    const printButton = $("printReportButton");

    let student = null;
    let allResults = [];
    let periods = [];
    let resultStatus = "NOT_GENERATED";
    let resultMessage = "";

    // ==========================================
    // CLASS TEACHER ASSIGNMENTS
    // ==========================================

    const teacherAssignments = {
        "KG ONE": "Mrs Samuel",
        "KG TWO": "Mrs Samuel",
        "NURSERY ONE": "Mrs Samuel",
        "NURSERY TWO": "Miss Eniola",
        "PRIMARY ONE": "Miss Eniola",
        "PRIMARY TWO": "Miss Esther",
        "PRIMARY FOUR": "Miss Keji",
        "JSS ONE": "Miss Esther",
        "JSS TWO": "Mr Alabi",
        "JSS THREE": "Mr Alabi",
        "SSS ONE": "Mr Afeez",
        "SSS TWO": "Mr Sodiq",
        "SSS THREE": "Mr Sodiq"
    };

    // ==========================================
    // NORMALISE CLASS NAME
    // ==========================================

    function getClassKey(name) {

        let value = String(name || "")
            .normalize("NFKC")
            .trim()
            .toUpperCase()
            .replace(/[_-]+/g, " ")
            .replace(/\s+/g, " ");

        const numberWords = {
            "1": "ONE",
            "2": "TWO",
            "3": "THREE",
            "4": "FOUR"
        };

        value = value.replace(
            /^(KG|NURSERY|PRIMARY|JSS|SSS)\s*(ONE|TWO|THREE|FOUR|1|2|3|4)$/,
            function (match, prefix, number) {
                return prefix + " " +
                    (numberWords[number] || number);
            }
        );

        return value;
    }

    // ==========================================
    // GET CLASS TEACHER
    // ==========================================

    function getTeacherSignature(className) {

        const classKey = getClassKey(className);

        const signature = teacherAssignments[classKey] || "";

        console.log("DSMS Teacher Lookup:", {
            originalClass: className,
            normalizedClass: classKey,
            teacher: signature || "NOT FOUND"
        });

        return signature;
    }

    // ==========================================
    // DISPLAY MESSAGES
    // ==========================================

    function showMessage(text, type = "status") {

        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;
    }

    // ==========================================
    // SAFE HTML
    // ==========================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    // ==========================================
    // FORMAT SCORES
    // ==========================================

    function formatScore(value) {

        if (value === null || value === undefined || value === "") {
            return "-";
        }

        const number = Number(value);

        return Number.isFinite(number)
            ? number.toFixed(2).replace(/\.00$/, "")
            : "-";
    }

    // ==========================================
    // TEACHER'S COMMENTS
    // ==========================================

    function getTeacherComment(average) {

        if (average >= 80)
            return "An outstanding performance. Keep up the excellent work and continue to maintain this high standard.";

        if (average >= 70)
            return "A very good performance. Continue to work hard and aim for even greater academic achievements.";

        if (average >= 60)
            return "A good performance. With more dedication and consistent study, you can achieve even better results.";

        if (average >= 50)
            return "A fair performance. More concentration, regular revision and commitment to studies are encouraged.";

        if (average >= 40)
            return "You need to put in more effort. Pay closer attention to your studies and seek assistance where necessary.";

        return "Your performance requires serious improvement. Be more committed to your studies and work closely with your teachers.";
    }

    // ==========================================
    // PRINCIPAL'S COMMENTS
    // ==========================================

    function getPrincipalComment(average) {

        if (average >= 80)
            return "Excellent result! We commend your hard work, discipline and dedication. Keep striving for greater excellence. God bless you.";

        if (average >= 70)
            return "Very good result. You have demonstrated commendable academic ability. Continue to work hard and aim higher.";

        if (average >= 60)
            return "Good effort. We encourage you to remain focused, disciplined and determined to achieve greater success.";

        if (average >= 50)
            return "Satisfactory effort. You are encouraged to improve your study habits and demonstrate greater commitment next term.";

        if (average >= 40)
            return "Your performance needs improvement. Greater seriousness, discipline and regular study are expected.";

        return "Your academic performance is below expectation. You must work harder, improve your commitment and seek guidance from your teachers.";
    }

    // ==========================================
    // RESET REPORT CARD
    // ==========================================

    function resetResult() {

        if (reportCard) {
            reportCard.classList.add("hidden");
        }

        if (resultTable) {
            resultTable.innerHTML =
                '<tr><td colspan="7">No result loaded.</td></tr>';
        }

        [
            "studentName",
            "admissionNumber",
            "studentClass",
            "academicSession",
            "academicTerm",
            "studentPosition",
            "teacherComment",
            "principalComment",
            "teacherSignature",
            "reportPeriod",
            "resumptionDate"
        ].forEach(id => {

            const element = $(id);

            if (element) {
                element.textContent = "-";
            }
        });

        [
            "subjectCount",
            "overallTotal",
            "averageScore"
        ].forEach(id => {

            const element = $(id);

            if (element) {
                element.textContent = "0";
            }
        });
    }

    // ==========================================
    // READ STUDENT LOGIN SESSION
    // ==========================================

    try {

        const savedStudent = sessionStorage.getItem("dsmsStudent");
        const savedResults = sessionStorage.getItem("dsmsStudentResults");

        if (!savedStudent) {
            window.location.replace("student-login.html");
            return;
        }

        student = JSON.parse(savedStudent);
        allResults = JSON.parse(savedResults || "[]");

        if (!student || !student.id || !student.student_id) {
            throw new Error("Student account information is incomplete.");
        }

        if (!Array.isArray(allResults)) {
            throw new Error("Invalid result information.");
        }

        // Optional status values, if the login page stores them.

        resultStatus =
            sessionStorage.getItem("dsmsStudentResultStatus") ||
            "NOT_GENERATED";

        resultMessage =
            sessionStorage.getItem("dsmsStudentResultMessage") || "";

        // SHOW STUDENT DETAILS

        $("welcomeName").textContent =
            student.full_name || "Student";

        $("welcomeID").textContent =
            student.student_id || "-";

        $("welcomeClass").textContent =
            student.class_name || "-";

        // APPROVED FULL-TERM RESULTS ONLY

        allResults = allResults.filter(result =>
            result.approved === true &&
            result.assessment_type === "full_term"
        );

        // DO NOT SHOW RESULT WARNINGS HERE.
        // THE PUPIL MUST CLICK CHECK RESULT FIRST.

        resetResult();

        if (periodSelect) {
            periodSelect.innerHTML =
                '<option value="">Click Check Result to view results</option>';
        }

        console.log("DSMS student dashboard opened successfully.");

    } catch (error) {

        console.error("Dashboard initialization error:", error);

        showMessage(
            "Unable to open dashboard: " + error.message,
            "error"
        );
    }

    // ==========================================
    // BUILD ACADEMIC PERIODS
    // ==========================================

    function buildAcademicPeriods() {

        const periodMap = new Map();

        allResults.forEach(result => {

            const key = JSON.stringify([
                result.academic_session,
                result.term
            ]);

            if (!periodMap.has(key)) {

                periodMap.set(key, {
                    id: key,
                    academic_session: result.academic_session,
                    term: result.term
                });
            }
        });

        periods = Array.from(periodMap.values());

        // SORT NEWEST SESSION FIRST

        periods.sort((a, b) => {

            const sessionA = Number(
                String(a.academic_session).split("/")[0]
            );

            const sessionB = Number(
                String(b.academic_session).split("/")[0]
            );

            if (sessionA !== sessionB) {
                return sessionB - sessionA;
            }

            const termOrder = {
                "First Term": 1,
                "Second Term": 2,
                "Third Term": 3
            };

            return (termOrder[b.term] || 0) -
                   (termOrder[a.term] || 0);
        });

        if (!periodSelect) return;

        periodSelect.innerHTML =
            '<option value="">Select Academic Session / Term</option>';

        periods.forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term;

            periodSelect.appendChild(option);
        });
    }

    // ==========================================
    // CHECK RESULT BUTTON
    // ==========================================

    if (checkResultButton) {

        checkResultButton.addEventListener("click", function () {

            resetResult();

            // NO APPROVED RESULTS

            if (!allResults.length) {

                if (periodSelect) {
                    periodSelect.innerHTML =
                        '<option value="">No available result</option>';
                }

                let displayMessage =
                    "Your result has not yet been generated. Please check again later.";

                if (
                    resultStatus === "PENDING_APPROVAL"
                ) {
                    displayMessage =
                        resultMessage ||
                        "Your result is awaiting approval. Please check again later.";
                } else if (
                    resultStatus === "ERROR"
                ) {
                    displayMessage =
                        resultMessage ||
                        "Unable to retrieve your result. Please try again later.";
                } else if (
                    resultStatus === "INVALID_RESULT_DATA"
                ) {
                    displayMessage =
                        resultMessage ||
                        "A result requires correction. Please contact the school administration.";
                } else if (resultMessage) {
                    displayMessage = resultMessage;
                }

                showMessage(displayMessage, "status");

                return;
            }

            // RESULTS EXIST: BUILD PERIODS

            buildAcademicPeriods();

            if (!periods.length) {

                showMessage(
                    "No approved examination results are available for this period.",
                    "status"
                );

                return;
            }

            // LOAD THE MOST RECENT PERIOD

            periodSelect.value = periods[0].id;

            loadStudentResult();
        });
    }

    // ==========================================
    // LOAD STUDENT RESULT
    // ==========================================

    function loadStudentResult() {

        resetResult();

        const periodId = periodSelect?.value;

        if (!periodId) {

            showMessage(
                "Please select an academic period.",
                "error"
            );

            return;
        }

        const period = periods.find(p => p.id === periodId);

        if (!period) {

            showMessage(
                "Academic period not found.",
                "error"
            );

            return;
        }

        try {

            const data = allResults.filter(record =>
                record.academic_session === period.academic_session &&
                record.term === period.term
            );

            if (!data.length) {

                showMessage(
                    "No approved results are available for this period.",
                    "status"
                );

                return;
            }

            // VALIDATE SCORES

            for (const record of data) {

                const total = Number(record.score);

                if (
                    record.score === null ||
                    !Number.isFinite(total) ||
                    total < 0 ||
                    total > 100
                ) {
                    throw new Error(
                        "Invalid result detected in " + record.subject
                    );
                }

                if (
                    record.ca_score !== null &&
                    record.exam_score !== null
                ) {

                    const ca = Number(record.ca_score);
                    const exam = Number(record.exam_score);

                    if (
                        !Number.isFinite(ca) ||
                        !Number.isFinite(exam) ||
                        Math.abs(ca + exam - total) > 0.011
                    ) {
                        throw new Error(
                            "Score mismatch in " + record.subject
                        );
                    }
                }
            }

            // CALCULATE TOTAL AND AVERAGE

            const overallTotal = data.reduce(
                (sum, record) => sum + Number(record.score),
                0
            );

            const average = overallTotal / data.length;

            // STUDENT INFORMATION

            $("studentName").textContent =
                student.full_name || "-";

            $("admissionNumber").textContent =
                student.student_id || "-";

            $("studentClass").textContent =
                student.class_name || "-";

            $("academicSession").textContent =
                period.academic_session;

            $("academicTerm").textContent =
                period.term;

            $("reportPeriod").textContent =
                period.academic_session + " | " + period.term;

            $("studentPosition").textContent =
                data[0]?.class_position || "Not Available";

            // SUBJECT TABLE

            resultTable.innerHTML = data.map((record, index) => `

                <tr>
                    <td>${index + 1}</td>

                    <td>${escapeHTML(record.subject)}</td>

                    <td>${formatScore(record.ca_score)}</td>

                    <td>${formatScore(record.exam_score)}</td>

                    <td>
                        <strong>${formatScore(record.score)}</strong>
                    </td>

                    <td>${escapeHTML(record.grade)}</td>

                    <td>${escapeHTML(record.remark)}</td>
                </tr>

            `).join("");

            // SUMMARY

            $("subjectCount").textContent = data.length;

            $("overallTotal").textContent =
                formatScore(overallTotal);

            $("averageScore").textContent =
                average.toFixed(2);

            // COMMENTS

            $("teacherComment").textContent =
                getTeacherComment(average);

            $("principalComment").textContent =
                getPrincipalComment(average);

            // CLASS TEACHER SIGNATURE

            const teacherSignature =
                getTeacherSignature(student.class_name);

            $("teacherSignature").textContent =
                teacherSignature || "Teacher assignment not found";

            // RESUMPTION DATE

            $("resumptionDate").textContent =
                "Monday, 4th January, 2027";

            // DISPLAY REPORT

            reportCard.classList.remove("hidden");

            showMessage(
                "Your examination result has loaded successfully.",
                "success"
            );

        } catch (error) {

            console.error("Student result error:", error);

            resetResult();

            showMessage(
                "Unable to load your result: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // CHANGE ACADEMIC PERIOD
    // ==========================================

    if (periodSelect) {

        periodSelect.addEventListener("change", function () {

            if (!allResults.length) return;

            loadStudentResult();
        });
    }

    // ==========================================
    // BACK TO DASHBOARD
    // ==========================================

    if (backToHomeButton) {

        backToHomeButton.addEventListener("click", function () {

            resetResult();

            if (message) {
                message.textContent = "";
            }
        });
    }

    // ==========================================
    // LOGOUT
    // ==========================================

    if (logoutButton) {

        logoutButton.addEventListener("click", function () {

            if (!confirm("Are you sure you want to log out?")) {
                return;
            }

            sessionStorage.removeItem("dsmsStudent");
            sessionStorage.removeItem("dsmsStudentResults");
            sessionStorage.removeItem("dsmsStudentResultStatus");
            sessionStorage.removeItem("dsmsStudentResultMessage");

            window.location.replace("student-login.html");
        });
    }

    // ==========================================
    // PRINT RESULT
    // ==========================================

    if (printButton) {

        printButton.addEventListener("click", function () {

            if (
                !reportCard ||
                reportCard.classList.contains("hidden")
            ) {
                showMessage(
                    "Load your result before printing.",
                    "error"
                );

                return;
            }

            window.print();
        });
    }

});
