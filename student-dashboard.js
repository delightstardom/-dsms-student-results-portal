
document.addEventListener("DOMContentLoaded", function () {

    "use strict";

    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const reportCard = $("reportCard");
    const resultTable = $("resultTable");
    const message = $("message");

    let student = null;
    let allResults = [];
    let periods = [];

    // ==================================================
    // CLASS TEACHER ASSIGNMENTS
    // ==================================================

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

    // ==================================================
    // NORMALISE CLASS NAMES
    // ==================================================

    function getClassKey(name) {

        let key = String(name || "")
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

        // Convert KG1, KG 1, SSS1, SSS 1, etc.
        key = key.replace(
            /^(KG|NURSERY|PRIMARY|JSS|SSS)\s*(1|2|3|4)$/,
            function (match, prefix, number) {
                return prefix + " " + numberWords[number];
            }
        );

        return key;
    }

    // ==================================================
    // GET CLASS TEACHER
    // ==================================================

    function getTeacherSignature(className) {

        const classKey = getClassKey(className);

        const teacher = teacherAssignments[classKey] || "";

        console.log("DSMS TEACHER SIGNATURE CHECK:", {
            originalClass: className,
            normalizedClass: classKey,
            assignedTeacher: teacher || "NOT FOUND"
        });

        return teacher;
    }

    // ==================================================
    // MESSAGES
    // ==================================================

    function showMessage(text, type = "status") {

        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;
    }

    // ==================================================
    // SAFE HTML
    // ==================================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    // ==================================================
    // FORMAT SCORE
    // ==================================================

    function formatScore(value) {

        if (value === null || value === undefined || value === "") {
            return "-";
        }

        const number = Number(value);

        return Number.isFinite(number)
            ? number.toFixed(2).replace(/\.00$/, "")
            : "-";
    }

    // ==================================================
    // COMMENTS
    // ==================================================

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

    // ==================================================
    // RESET REPORT
    // ==================================================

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

            if (element) element.textContent = "-";
        });

        [
            "subjectCount",
            "overallTotal",
            "averageScore"
        ].forEach(id => {

            const element = $(id);

            if (element) element.textContent = "0";
        });
    }

    // ==================================================
    // LOGOUT
    // ==================================================

    const logoutButton = $("logoutButton");

    if (logoutButton) {

        logoutButton.addEventListener("click", function () {

            if (!confirm("Are you sure you want to log out?")) {
                return;
            }

            sessionStorage.removeItem("dsmsStudent");
            sessionStorage.removeItem("dsmsStudentResults");

            window.location.replace("student-login.html");
        });
    }

    // ==================================================
    // CHECK STUDENT SESSION
    // ==================================================

    try {

        const savedStudent =
            sessionStorage.getItem("dsmsStudent");

        const savedResults =
            sessionStorage.getItem("dsmsStudentResults");

        if (!savedStudent) {

            window.location.replace("student-login.html");
            return;
        }

        student = JSON.parse(savedStudent);
        allResults = JSON.parse(savedResults || "[]");

        if (
            !student ||
            !student.id ||
            !student.student_id
        ) {
            throw new Error("Student account information is incomplete.");
        }

        if (!Array.isArray(allResults)) {
            throw new Error("Invalid result information.");
        }

        // Use the student's actual saved class name.
        const studentClass =
            student.class_name ||
            student.className ||
            student.class ||
            "";

        console.log("DSMS STUDENT SESSION:", {
            studentID: student.student_id,
            studentName: student.full_name,
            studentClass: studentClass
        });

        // ======================================
        // STUDENT INFORMATION
        // ======================================

        $("welcomeName").textContent =
            student.full_name || "Student";

        $("welcomeID").textContent =
            student.student_id || "-";

        $("welcomeClass").textContent =
            studentClass || "-";

        // ======================================
        // APPROVED FULL-TERM RESULTS ONLY
        // ======================================

        allResults = allResults.filter(result =>
            result.approved === true &&
            result.assessment_type === "full_term"
        );

        // ======================================
        // BUILD ACADEMIC PERIODS
        // ======================================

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

        periodSelect.innerHTML =
            '<option value="">Select Academic Session / Term</option>';

        periods.forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term;

            periodSelect.appendChild(option);
        });

        // ======================================
        // NO APPROVED RESULTS
        // ======================================

        if (!periods.length) {

            resetResult();

            showMessage(
                "Your approved examination results are not available yet. Please check again later.",
                "status"
            );

            return;
        }

        // ======================================
        // SELECT MOST RECENT AVAILABLE PERIOD
        // ======================================

        periodSelect.selectedIndex = 1;

        loadStudentResult();

    } catch (error) {

        console.error("Dashboard initialization error:", error);

        showMessage(
            "Unable to open dashboard: " + error.message,
            "error"
        );
    }

    // ==================================================
    // LOAD STUDENT RESULT
    // ==================================================

    function loadStudentResult() {

        resetResult();

        const periodId = periodSelect.value;

        if (!periodId) {

            showMessage(
                "Please select an academic period.",
                "error"
            );

            return;
        }

        const period = periods.find(
            p => p.id === periodId
        );

        if (!period) {

            showMessage("Academic period not found.", "error");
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

            // ==================================
            // VALIDATE SCORES
            // ==================================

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

            // ==================================
            // CALCULATE SUMMARY
            // ==================================

            const overallTotal = data.reduce(
                (sum, record) => sum + Number(record.score),
                0
            );

            const average = overallTotal / data.length;

            // ==================================
            // STUDENT CLASS
            // ==================================

            const studentClass =
                student.class_name ||
                student.className ||
                student.class ||
                "";

            // ==================================
            // STUDENT INFORMATION
            // ==================================

            $("studentName").textContent =
                student.full_name || "-";

            $("admissionNumber").textContent =
                student.student_id || "-";

            $("studentClass").textContent =
                studentClass || "-";

            $("academicSession").textContent =
                period.academic_session;

            $("academicTerm").textContent =
                period.term;

            $("reportPeriod").textContent =
                period.academic_session + " | " + period.term;

            $("studentPosition").textContent =
                data[0]?.class_position || "Not Available";

            // ==================================
            // SUBJECT TABLE
            // ==================================

            resultTable.innerHTML = data.map((record, index) => {

                return `
                    <tr>
                        <td>${index + 1}</td>
                        <td>${escapeHTML(record.subject)}</td>
                        <td>${formatScore(record.ca_score)}</td>
                        <td>${formatScore(record.exam_score)}</td>
                        <td><strong>${formatScore(record.score)}</strong></td>
                        <td>${escapeHTML(record.grade)}</td>
                        <td>${escapeHTML(record.remark)}</td>
                    </tr>
                `;

            }).join("");

            // ==================================
            // SUMMARY
            // ==================================

            $("subjectCount").textContent = data.length;

            $("overallTotal").textContent =
                formatScore(overallTotal);

            $("averageScore").textContent =
                average.toFixed(2);

            // ==================================
            // COMMENTS
            // ==================================

            $("teacherComment").textContent =
                getTeacherComment(average);

            $("principalComment").textContent =
                getPrincipalComment(average);

            // ==================================
            // CLASS TEACHER SIGNATURE
            // ==================================

            const teacherSignatureElement =
                $("teacherSignature");

            const teacherSignature =
                getTeacherSignature(studentClass);

            if (teacherSignatureElement) {

                teacherSignatureElement.textContent =
                    teacherSignature || "Teacher assignment not found";

            } else {

                console.error(
                    "DSMS: HTML element with ID teacherSignature was not found."
                );
            }

            // ==================================
            // RESUMPTION DATE
            // ==================================

            $("resumptionDate").textContent =
                "Monday, 4th January, 2027";

            // ==================================
            // DISPLAY REPORT
            // ==================================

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

    // ==================================================
    // CHANGE ACADEMIC PERIOD
    // ==================================================

    if (periodSelect) {

        periodSelect.addEventListener(
            "change",
            loadStudentResult
        );
    }

    // ==================================================
    // PRINT RESULT
    // ==================================================

    const printButton = $("printReportButton");

    if (printButton) {

        printButton.addEventListener("click", function () {

            if (reportCard.classList.contains("hidden")) {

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
