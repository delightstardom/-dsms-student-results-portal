
document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const studentSelect = $("studentSelect");
    const reportCard = $("reportCard");
    const resultTable = $("resultTable");
    const message = $("message");

    let periods = [];
    let classes = [];
    let students = [];
    let currentStudent = null;
    let currentPeriod = null;
    let loading = false;

    const SCHOOL_LOGO = "assets/dsms-logo.jpeg";
    const PRINCIPAL_SIGNATURE = "assets/principal-signature.png";

    // ==================================================
    // TEACHER SIGNATURE ASSIGNMENTS
    // ==================================================

    // ==================================================
    // TEACHER SIGNATURE ASSIGNMENTS
    // ==================================================

    const teacherAssignments = {
        "KG ONE": "M. Samuel",
        "KG TWO": "M. Samuel",
        "NURSERY ONE": "M. Samuel",
        "NURSERY TWO": "E. Eniola",
        "PRIMARY ONE": "E. Eniola",
        "PRIMARY TWO": "E. Esther",
        "PRIMARY FOUR": "K. Keji",
        "JSS ONE": "E. Esther",
        "JSS TWO": "A. Alabi",
        "JSS THREE": "A. Alabi",
        "SSS ONE": "A. Afeez",
        "SSS TWO": "S. Sodiq",
        "SSS THREE": "S. Sodiq"
    };

    // ==================================================
    // NORMALIZE CLASS NAMES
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

        key = key.replace(
            /^(KG|NURSERY|PRIMARY|JSS|SSS)\s*(1|2|3|4)$/,
            (match, prefix, number) =>
                prefix + " " + numberWords[number]
        );

        return key;
    }

    function getTeacherSignature(className) {
        const classKey = getClassKey(className);
        const signature = teacherAssignments[classKey] || "";

        console.log("DSMS Teacher Signature:", {
            originalClass: className,
            normalizedClass: classKey,
            teacher: signature || "NOT FOUND"
        });

        return signature;
    }

    // ==================================================
    // GENERAL FUNCTIONS
    // ==================================================

    function showMessage(text, type = "status") {

        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;

    }

    function clearMessage() {

        if (!message) return;

        message.textContent = "";
        message.className = "message";

    }

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[c]);

    }

    function formatScore(value) {

        const number = Number(value);

        if (!Number.isFinite(number)) return "0";

        return number.toFixed(2).replace(/\.00$/, "");

    }

    function ordinal(position) {

        if (position % 100 >= 11 && position % 100 <= 13) {
            return position + "th";
        }

        switch (position % 10) {
            case 1: return position + "st";
            case 2: return position + "nd";
            case 3: return position + "rd";
            default: return position + "th";
        }

    }

    function resetResult() {

        currentStudent = null;
        currentPeriod = null;

        reportCard.classList.add("hidden");

        resultTable.innerHTML =
            '<tr><td colspan="7">No result loaded.</td></tr>';

        const fields = [
            "studentName",
            "admissionNumber",
            "studentClass",
            "academicSession",
            "academicTerm",
            "studentPosition",
            "teacherComment",
            "principalComment",
            "teacherSignature",
            "reportPeriod"
        ];

        fields.forEach(id => {

            if ($(id)) {
                $(id).textContent = "-";
            }

        });

        [
            "subjectCount",
            "overallTotal",
            "averageScore"
        ].forEach(id => {

            if ($(id)) {
                $(id).textContent = "0";
            }

        });

    }

    // ==================================================
    // REPORT IMAGES
    // ==================================================

    function loadReportImages() {

        const logo = $("schoolLogo");
        const principal = $("principalSignature");

        if (logo) {

            logo.src = SCHOOL_LOGO;

            logo.onerror = function () {
                this.style.display = "none";

                if ($("logoFallback")) {
                    $("logoFallback").style.display = "flex";
                }
            };

            logo.onload = function () {

                if ($("logoFallback")) {
                    $("logoFallback").style.display = "none";
                }

                this.style.display = "block";

            };

        }

        if (principal) {

            principal.src = PRINCIPAL_SIGNATURE;

            principal.onerror = function () {
                this.style.display = "none";
            };

            principal.onload = function () {
                this.style.display = "block";
            };

        }

    }

    // ==================================================
    // AUTOMATIC COMMENTS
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
    // ADMINISTRATOR VERIFICATION
    // ==================================================

    async function verifyAdmin() {

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {

            window.location.href = "adml.html";
            return false;

        }

        const { data: admin, error } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) throw error;

        if (!admin) {

            await db.auth.signOut();

            window.location.href = "adml.html";
            return false;

        }

        return true;

    }

    // ==================================================
    // LOAD ACADEMIC PERIODS
    // ==================================================

    async function loadPeriods() {

        periodSelect.innerHTML =
            '<option value="">Loading periods...</option>';

        const { data, error } = await db
            .from("academic_periods")
            .select("id, academic_session, term, is_current")
            .order("created_at", { ascending: false });

        if (error) throw error;

        periods = data || [];

        periodSelect.innerHTML =
            '<option value="">Select Academic Period</option>';

        periods.forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term +
                (period.is_current ? " (Current)" : "");

            periodSelect.appendChild(option);

        });

        const current = periods.find(p => p.is_current);

        if (current) {
            periodSelect.value = current.id;
        }

    }

    // ==================================================
    // LOAD CLASSES
    // ==================================================

    async function loadClasses() {

        classSelect.innerHTML =
            '<option value="">Loading classes...</option>';

        const { data, error } = await db
            .from("classes")
            .select("id, class_name, is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) throw error;

        classes = data || [];

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        classes.forEach(cls => {

            const option = document.createElement("option");

            option.value = cls.class_name;
            option.textContent = cls.class_name;

            classSelect.appendChild(option);

        });

    }

    // ==================================================
    // LOAD STUDENTS
    // ==================================================

    async function loadStudents() {

        const className = classSelect.value;

        studentSelect.disabled = true;
        students = [];

        resetResult();

        if (!className) {

            studentSelect.innerHTML =
                '<option value="">Select class first</option>';

            return;

        }

        studentSelect.innerHTML =
            '<option value="">Loading students...</option>';

        const { data, error } = await db
            .from("students")
            .select("id, student_id, full_name, class_name, status")
            .eq("class_name", className)
            .eq("status", "active")
            .is("deleted_at", null)
            .order("full_name");

        if (error) throw error;

        students = data || [];

        studentSelect.innerHTML =
            '<option value="">Select Student</option>';

        students.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;

            option.textContent =
                student.full_name + " (" + student.student_id + ")";

            studentSelect.appendChild(option);

        });

        studentSelect.disabled = students.length === 0;

        if (!students.length) {

            studentSelect.innerHTML =
                '<option value="">No active students found</option>';

        }

    }

    // ==================================================
    // CALCULATE POSITION USING APPROVED RESULTS ONLY
    // ==================================================

    async function calculatePosition(student, period) {

        const studentIds = students.map(s => String(s.id));

        if (!studentIds.length) return "Not Available";

        const { data, error } = await db
            .from("results")
            .select("student_id, score")
            .in("student_id", studentIds)
            .eq("academic_session", period.academic_session)
            .eq("term", period.term)
            .eq("assessment_type", "full_term")
            .eq("approved", true);

        if (error) throw error;

        if (!data || !data.length) return "Not Available";

        const totals = {};

        data.forEach(record => {

            const id = String(record.student_id);
            const score = Number(record.score);

            if (!Number.isFinite(score)) return;

            if (!totals[id]) {
                totals[id] = {
                    total: 0,
                    subjects: 0
                };
            }

            totals[id].total += score;
            totals[id].subjects++;

        });

        const ranking = Object.entries(totals)
            .filter(([id, value]) =>
                studentIds.includes(id) &&
                value.subjects > 0
            )
            .map(([id, value]) => ({
                id,
                average: value.total / value.subjects
            }))
            .sort((a, b) => b.average - a.average);

        const studentRank = ranking.find(
            item => item.id === String(student.id)
        );

        if (!studentRank) return "Not Available";

        const position = ranking.filter(
            item => item.average > studentRank.average
        ).length + 1;

        return ordinal(position);

    }

    // ==================================================
    // LOAD INDIVIDUAL STUDENT RESULT
    // ==================================================

    async function loadStudentResult() {

        if (loading) return;

        clearMessage();
        resetResult();

        const studentId = studentSelect.value;
        const periodId = periodSelect.value;

        if (!studentId || !periodId || !classSelect.value) {

            showMessage(
                "Select academic period, class and student.",
                "error"
            );

            return;

        }

        const student = students.find(
            s => String(s.id) === String(studentId)
        );

        const period = periods.find(
            p => String(p.id) === String(periodId)
        );

        if (!student || !period) {

            showMessage(
                "Invalid student or academic period.",
                "error"
            );

            return;

        }

        loading = true;

        $("viewReportButton").disabled = true;
        $("refreshButton").disabled = true;

        showMessage(
            "Loading approved examination results...",
            "status"
        );

        try {

            const { data, error } = await db
                .from("results")
                .select(`
                    student_id,
                    academic_session,
                    term,
                    subject,
                    score,
                    total_score,
                    grade,
                    remark,
                    ca_score,
                    exam_score,
                    approved,
                    assessment_type
                `)
                .eq("student_id", student.id)
                .eq("academic_session", period.academic_session)
                .eq("term", period.term)
                .eq("assessment_type", "full_term")
                .eq("approved", true)
                .order("subject");

            if (error) throw error;

            if (!data || !data.length) {

                showMessage(
                    "No approved result is available for this student and academic period.",
                    "error"
                );

                return;

            }

            // VALIDATE SCORES

            for (const record of data) {

                const ca = Number(record.ca_score);
                const exam = Number(record.exam_score);
                const total = Number(record.score);

                if (
                    record.ca_score === null ||
                    record.exam_score === null ||
                    record.score === null ||
                    !Number.isFinite(ca) ||
                    !Number.isFinite(exam) ||
                    !Number.isFinite(total) ||
                    ca < 0 ||
                    exam < 0 ||
                    total < 0 ||
                    total > 100
                ) {

                    throw new Error(
                        "Invalid score detected in " + record.subject
                    );

                }

                if (Math.abs(ca + exam - total) > 0.011) {

                    throw new Error(
                        "CA, examination and total scores do not agree in " +
                        record.subject
                    );

                }

            }

            // CALCULATE TOTAL AND AVERAGE

            const overallTotal = data.reduce(
                (sum, record) => sum + Number(record.score),
                0
            );

            const average = overallTotal / data.length;

            const position = await calculatePosition(student, period);

            // STUDENT INFORMATION

            $("studentName").textContent = student.full_name;
            $("admissionNumber").textContent = student.student_id;
            $("studentClass").textContent = student.class_name;

            $("academicSession").textContent =
                period.academic_session;

            $("academicTerm").textContent = period.term;

            $("reportPeriod").textContent =
                period.academic_session + " | " + period.term;

            $("studentPosition").textContent = position;

            // REPORT TITLE

            const reportTitle =
                document.querySelector(".report-title h2");

            if (reportTitle) {

                reportTitle.textContent =
                    period.term.toUpperCase() +
                    " EXAMINATION RESULT";

            }

            // SUBJECT TABLE

            resultTable.innerHTML = data.map((record, index) => `

                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(record.subject)}</td>
                    <td>${formatScore(record.ca_score)}</td>
                    <td>${formatScore(record.exam_score)}</td>
                    <td><strong>${formatScore(record.score)}</strong></td>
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

            // TEACHER SIGNATURE

            const signature =
                getTeacherSignature(student.class_name);

            $("teacherSignature").textContent =
                signature || "Teacher assignment not found";

            // SAVE CURRENT REPORT

            currentStudent = student;
            currentPeriod = period;

            reportCard.classList.remove("hidden");

            showMessage(
                "Approved student examination report loaded successfully.",
                "success"
            );

        } catch (error) {

            resetResult();

            console.error("Result loading error:", error);

            showMessage(
                "Unable to load result: " + error.message,
                "error"
            );

        } finally {

            loading = false;

            $("viewReportButton").disabled = false;
            $("refreshButton").disabled = false;

        }

    }

    // ==================================================
    // PRINT REPORT
    // ==================================================

    async function printReport() {

        if (!currentStudent || !currentPeriod) {

            showMessage(
                "Load a student result before printing.",
                "error"
            );

            return;

        }

        const printButton = $("printReportButton");

        printButton.disabled = true;

        try {

            await new Promise(resolve =>
                requestAnimationFrame(resolve)
            );

            window.print();

        } catch (error) {

            console.error("Print error:", error);

            showMessage(
                "Unable to open the print window. Please try again.",
                "error"
            );

        } finally {

            printButton.disabled = false;

        }

    }

    // ==================================================
    // EVENT LISTENERS
    // ==================================================

    classSelect.addEventListener("change", async function () {

        clearMessage();

        try {

            await loadStudents();

        } catch (error) {

            showMessage(
                "Unable to load students: " + error.message,
                "error"
            );

        }

    });

    studentSelect.addEventListener("change", function () {

        resetResult();
        clearMessage();

    });

    periodSelect.addEventListener("change", function () {

        resetResult();
        clearMessage();

    });

    $("viewReportButton").addEventListener(
        "click",
        loadStudentResult
    );

    $("refreshButton").addEventListener(
        "click",
        loadStudentResult
    );

    $("printReportButton").addEventListener(
        "click",
        printReport
    );

    // ==================================================
    // INITIALIZE
    // ==================================================

    try {

        if (!db) {

            throw new Error(
                "Supabase connection not found. Check supabase.js."
            );

        }

        showMessage(
            "Verifying administrator access...",
            "status"
        );

        const isAdmin = await verifyAdmin();

        if (!isAdmin) return;

        loadReportImages();

        await loadPeriods();
        await loadClasses();

        resetResult();
        clearMessage();

    } catch (error) {

        console.error("Initialization error:", error);

        showMessage(
            "Initialization failed: " + error.message,
            "error"
        );

    }

});
