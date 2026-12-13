
/* =========================================================
   DSMS RESULTS PORTAL
   EDIT / CORRECT PREVIOUSLY GENERATED RESULTS
   ========================================================= */

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const $ = id => document.getElementById(id);

    // -----------------------------------------------------
    // PAGE ELEMENTS
    // -----------------------------------------------------

    const message = $("message");

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const studentSelect = $("studentSelect");

    const loadResultsButton = $("loadResultsButton");
    const resetFiltersButton = $("resetFiltersButton");

    const resultsSection = $("resultsSection");
    const resultsTableBody = $("resultsTableBody");

    const saveCorrectionsButton = $("saveCorrectionsButton");
    const cancelCorrectionsButton = $("cancelCorrectionsButton");

    const approvalOptions = $("approvalOptions");

    let academicPeriods = [];
    let classes = [];
    let students = [];
    let currentResults = [];
    let selectedStudent = null;
    let selectedPeriod = null;

    // -----------------------------------------------------
    // INITIAL CHECK
    // -----------------------------------------------------

    if (!db) {
        showMessage(
            "Supabase connection was not found. Please check supabase.js.",
            "error"
        );
        return;
    }

    // -----------------------------------------------------
    // MESSAGE DISPLAY
    // -----------------------------------------------------

    function showMessage(text, type = "info") {

        message.textContent = text;
        message.className = "message " + type;

        message.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "message";
    }

    // -----------------------------------------------------
    // SAFE HTML DISPLAY
    // -----------------------------------------------------

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // -----------------------------------------------------
    // ADMIN AUTHENTICATION
    // -----------------------------------------------------

    async function verifyAdmin() {

        const {
            data: { user },
            error: authError
        } = await db.auth.getUser();

        if (authError || !user) {
            throw new Error(
                "Your administrator session has expired. Please log in again."
            );
        }

        const { data: admin, error } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) {
            throw new Error(
                "Could not verify administrator access: " + error.message
            );
        }

        if (!admin) {
            throw new Error(
                "Access denied. Only authorised administrators can correct results."
            );
        }

        return user;
    }

    // -----------------------------------------------------
    // LOAD ACADEMIC PERIODS
    // -----------------------------------------------------

    async function loadAcademicPeriods() {

        periodSelect.innerHTML =
            '<option value="">Loading academic periods...</option>';

        const { data, error } = await db
            .from("academic_periods")
            .select("id, academic_session, term")
            .order("academic_session", { ascending: false });

        if (error) {
            throw new Error(
                "Unable to load academic periods: " + error.message
            );
        }

        academicPeriods = data || [];

        periodSelect.innerHTML =
            '<option value="">Select academic session / term</option>';

        academicPeriods.forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term;

            periodSelect.appendChild(option);
        });

        if (academicPeriods.length === 0) {
            periodSelect.innerHTML =
                '<option value="">No academic period found</option>';
        }
    }

    // -----------------------------------------------------
    // LOAD CLASSES
    // -----------------------------------------------------

    async function loadClasses() {

        classSelect.innerHTML =
            '<option value="">Loading classes...</option>';

        const { data, error } = await db
            .from("classes")
            .select("id, class_name")
            .eq("is_active", true)
            .order("class_name");

        if (error) {
            throw new Error(
                "Unable to load classes: " + error.message
            );
        }

        classes = data || [];

        classSelect.innerHTML =
            '<option value="">Select class</option>';

        classes.forEach(item => {

            const option = document.createElement("option");

            option.value = item.class_name;
            option.textContent = item.class_name;

            classSelect.appendChild(option);
        });

        if (classes.length === 0) {
            classSelect.innerHTML =
                '<option value="">No active classes found</option>';
        }
    }

    // -----------------------------------------------------
    // LOAD STUDENTS WHO HAVE RESULTS FOR THE PERIOD
    // -----------------------------------------------------

    async function loadStudents() {

        const className = classSelect.value;
        const periodId = periodSelect.value;

        studentSelect.innerHTML =
            '<option value="">Loading students...</option>';

        students = [];
        studentSelect.value = "";

        if (!className || !periodId) {

            studentSelect.innerHTML =
                '<option value="">Select period and class first</option>';

            return;
        }

        const period = academicPeriods.find(
            item => item.id === periodId
        );

        if (!period) {
            throw new Error("Selected academic period was not found.");
        }

        // Get students in the selected class.
        const { data: studentData, error: studentError } = await db
            .from("students")
            .select("id, student_id, full_name, class_name, department")
            .eq("class_name", className)
            .is("deleted_at", null)
            .order("full_name");

        if (studentError) {
            throw new Error(
                "Unable to load students: " + studentError.message
            );
        }

        const classStudents = studentData || [];

        if (classStudents.length === 0) {

            studentSelect.innerHTML =
                '<option value="">No students found in this class</option>';

            return;
        }

        // Find students who already have full-term results.
        const studentIds = classStudents.map(item => item.id);

        const { data: resultData, error: resultError } = await db
            .from("results")
            .select("student_id")
            .in("student_id", studentIds)
            .eq("academic_session", period.academic_session)
            .eq("term", period.term)
            .eq("assessment_type", "full_term");

        if (resultError) {
            throw new Error(
                "Unable to check existing results: " + resultError.message
            );
        }

        const studentsWithResults = new Set(
            (resultData || []).map(item => item.student_id)
        );

        students = classStudents.filter(
            student => studentsWithResults.has(student.id)
        );

        studentSelect.innerHTML =
            '<option value="">Select student</option>';

        students.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;

            option.textContent =
                student.full_name + " (" + student.student_id + ")";

            studentSelect.appendChild(option);
        });

        if (students.length === 0) {

            studentSelect.innerHTML =
                '<option value="">No generated results found for this selection</option>';

            showMessage(
                "No previously generated full-term results were found for this class and academic period.",
                "info"
            );
        }
    }

    // -----------------------------------------------------
    // DISPLAY STUDENT INFORMATION
    // -----------------------------------------------------

    function displayStudentInformation(student) {

        $("summaryName").textContent =
            student.full_name || "—";

        $("summaryStudentId").textContent =
            student.student_id || "—";

        $("summaryClass").textContent =
            student.class_name || "—";

        $("summaryDepartment").textContent =
            student.department || "Not applicable";
    }

    // -----------------------------------------------------
    // LOAD PREVIOUS RESULTS FOR SELECTED STUDENT
    // -----------------------------------------------------

    async function loadPreviousResults() {

        clearMessage();

        const studentId = studentSelect.value;
        const periodId = periodSelect.value;

        if (!periodId) {
            showMessage("Please select an academic session and term.", "error");
            return;
        }

        if (!classSelect.value) {
            showMessage("Please select a class.", "error");
            return;
        }

        if (!studentId) {
            showMessage("Please select a student.", "error");
            return;
        }

        selectedStudent = students.find(
            student => student.id === studentId
        );

        selectedPeriod = academicPeriods.find(
            period => period.id === periodId
        );

        if (!selectedStudent || !selectedPeriod) {
            showMessage("The selected student or academic period was not found.", "error");
            return;
        }

        loadResultsButton.disabled = true;
        loadResultsButton.textContent = "Loading...";

        try {

            const { data, error } = await db
                .from("results")
                .select(`
                    id,
                    student_id,
                    academic_session,
                    term,
                    subject,
                    score,
                    total_score,
                    grade,
                    remark,
                    approved,
                    assessment_type,
                    ca_score,
                    exam_score
                `)
                .eq("student_id", studentId)
                .eq("academic_session", selectedPeriod.academic_session)
                .eq("term", selectedPeriod.term)
                .eq("assessment_type", "full_term")
                .order("subject");

            if (error) {
                throw new Error(
                    "Unable to load previous results: " + error.message
                );
            }

            currentResults = data || [];

            if (currentResults.length === 0) {

                resultsSection.classList.add("hidden");

                showMessage(
                    "No full-term results were found for this student in the selected period.",
                    "info"
                );

                return;
            }

            // Check that every result has editable CA and exam scores.
            const incomplete = currentResults.some(result =>
                result.ca_score === null ||
                result.exam_score === null
            );

            if (incomplete) {

                resultsSection.classList.add("hidden");

                throw new Error(
                    "One or more existing results do not contain both CA and examination scores. Please check those records before correcting them."
                );
            }

            displayStudentInformation(selectedStudent);
            renderResultsTable();

            resultsSection.classList.remove("hidden");
            approvalOptions.classList.remove("hidden");

            saveCorrectionsButton.disabled = true;

            showMessage(
                currentResults.length +
                " previously generated subject result(s) loaded successfully.",
                "success"
            );

        } catch (error) {

            showMessage(error.message, "error");

        } finally {

            loadResultsButton.disabled = false;
            loadResultsButton.textContent = "Load Previous Results";
        }
    }

    // -----------------------------------------------------
    // DISPLAY RESULTS TABLE
    // -----------------------------------------------------

    function renderResultsTable() {

        resultsTableBody.innerHTML = "";

        currentResults.forEach((result, index) => {

            const approved = result.approved === true;

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${index + 1}</td>

                <td>
                    <strong>${escapeHTML(result.subject)}</strong>
                </td>

                <td>
                    <input
                        type="number"
                        class="score-input ca-input"
                        data-result-id="${escapeHTML(result.id)}"
                        value="${escapeHTML(result.ca_score)}"
                        min="0"
                        step="any"
                        aria-label="CA score for ${escapeHTML(result.subject)}"
                    >
                </td>

                <td>
                    <input
                        type="number"
                        class="score-input exam-input"
                        data-result-id="${escapeHTML(result.id)}"
                        value="${escapeHTML(result.exam_score)}"
                        min="0"
                        step="any"
                        aria-label="Examination score for ${escapeHTML(result.subject)}"
                    >
                </td>

                <td class="previous-total">
                    ${escapeHTML(result.score)}
                </td>

                <td class="grade-cell">
                    ${escapeHTML(result.grade || "—")}
                </td>

                <td>
                    ${escapeHTML(result.remark || "—")}
                </td>

                <td>
                    <span class="status ${
                        approved ? "status-approved" : "status-pending"
                    }">
                        ${approved ? "Approved" : "Pending"}
                    </span>
                </td>
            `;

            resultsTableBody.appendChild(row);
        });

        // Any score edit enables the save button.
        resultsTableBody.querySelectorAll(".score-input").forEach(input => {

            input.addEventListener("input", function () {

                saveCorrectionsButton.disabled = false;

            });

        });
    }

    // -----------------------------------------------------
    // GET CLASS SCORE LIMITS
    // -----------------------------------------------------

    function getScoreLimits() {

        const className = selectedStudent.class_name
            .trim()
            .toUpperCase();

        if (
            className.startsWith("JSS") ||
            className.startsWith("SSS")
        ) {
            return {
                ca: 40,
                exam: 60
            };
        }

        if (
            className.startsWith("PRIMARY") ||
            className.startsWith("KG") ||
            className.startsWith("NURSERY")
        ) {
            return {
                ca: 30,
                exam: 70
            };
        }

        throw new Error(
            "Could not identify the score limits for this student's class."
        );
    }

    // -----------------------------------------------------
    // COLLECT ONLY CHANGED SCORES
    // -----------------------------------------------------

    function collectCorrections() {

        const limits = getScoreLimits();

        const corrections = [];

        for (const result of currentResults) {

            const caInput = resultsTableBody.querySelector(
                `.ca-input[data-result-id="${result.id}"]`
            );

            const examInput = resultsTableBody.querySelector(
                `.exam-input[data-result-id="${result.id}"]`
            );

            if (!caInput || !examInput) {
                throw new Error(
                    "Could not read the score fields for " + result.subject
                );
            }

            const ca = caInput.value.trim();
            const exam = examInput.value.trim();

            if (ca === "" || exam === "") {
                throw new Error(
                    "Enter both CA and examination scores for " + result.subject
                );
            }

            const caScore = Number(ca);
            const examScore = Number(exam);

            if (!Number.isFinite(caScore) || !Number.isFinite(examScore)) {
                throw new Error(
                    "Invalid score entered for " + result.subject
                );
            }

            if (
                caScore < 0 ||
                caScore > limits.ca
            ) {
                throw new Error(
                    result.subject +
                    ": CA score must be between 0 and " +
                    limits.ca + "."
                );
            }

            if (
                examScore < 0 ||
                examScore > limits.exam
            ) {
                throw new Error(
                    result.subject +
                    ": Examination score must be between 0 and " +
                    limits.exam + "."
                );
            }

            const changed =
                caScore !== Number(result.ca_score) ||
                examScore !== Number(result.exam_score);

            if (changed) {

                corrections.push({
                    id: result.id,
                    subject: result.subject,
                    ca_score: caScore,
                    exam_score: examScore,
                    current_approval: result.approved === true
                });
            }
        }

        return corrections;
    }

    // -----------------------------------------------------
    // SAVE CORRECTIONS
    // -----------------------------------------------------

    async function saveCorrections() {

        clearMessage();

        if (!selectedStudent || !selectedPeriod) {
            showMessage("Please load a student's results first.", "error");
            return;
        }

        let corrections;

        try {

            corrections = collectCorrections();

        } catch (error) {

            showMessage(error.message, "error");
            return;
        }

        if (corrections.length === 0) {

            showMessage(
                "No score changes were detected. Nothing needs to be saved.",
                "info"
            );

            saveCorrectionsButton.disabled = true;
            return;
        }

        const approvalChoice = document.querySelector(
            'input[name="approvalChoice"]:checked'
        );

        if (!approvalChoice) {
            showMessage("Please select an approval option.", "error");
            return;
        }

        const confirmSave = confirm(
            "You are about to correct " +
            corrections.length +
            " subject result(s) for " +
            selectedStudent.full_name +
            ".\n\n" +
            "Academic period: " +
            selectedPeriod.academic_session +
            " - " +
            selectedPeriod.term +
            "\n\n" +
            "Do you want to continue?"
        );

        if (!confirmSave) {
            return;
        }

        saveCorrectionsButton.disabled = true;
        saveCorrectionsButton.textContent = "Saving Corrections...";

        let savedCount = 0;

        try {

            for (const correction of corrections) {

                const approvalStatus =
                    approvalChoice.value === "pending"
                        ? false
                        : correction.current_approval;

                const { data, error } = await db.rpc(
                    "dsms_correct_student_result",
                    {
                        p_result_id: correction.id,
                        p_ca_score: correction.ca_score,
                        p_exam_score: correction.exam_score,
                        p_approved: approvalStatus
                    }
                );

                if (error) {

                    throw new Error(
                        "Could not save " +
                        correction.subject +
                        ". " +
                        error.message +
                        " " +
                        savedCount +
                        " subject(s) were saved before this error."
                    );
                }

                if (!data || data.success !== true) {

                    throw new Error(
                        "The database did not confirm the correction for " +
                        correction.subject +
                        ". " +
                        savedCount +
                        " subject(s) were saved before this error."
                    );
                }

                savedCount++;
            }

            showMessage(
                "Success! " +
                savedCount +
                " subject result(s) corrected successfully. " +
                "Totals, grades and remarks have been recalculated by the database.",
                "success"
            );

            // Reload saved records from the database.
            await loadPreviousResults();

            saveCorrectionsButton.disabled = true;

        } catch (error) {

            showMessage(
                error.message +
                " Please reload the results and check which corrections were saved.",
                "error"
            );

            // Keep the page available so the administrator can inspect it.
            saveCorrectionsButton.disabled = false;

        } finally {

            saveCorrectionsButton.textContent = "Save Corrections";
        }
    }

    // -----------------------------------------------------
    // CANCEL UNSAVED CHANGES
    // -----------------------------------------------------

    function cancelChanges() {

        if (!currentResults.length) {
            return;
        }

        const confirmCancel = confirm(
            "Discard all unsaved score changes?"
        );

        if (!confirmCancel) {
            return;
        }

        renderResultsTable();

        saveCorrectionsButton.disabled = true;

        showMessage(
            "Unsaved changes have been cancelled.",
            "info"
        );
    }

    // -----------------------------------------------------
    // CLEAR FILTERS
    // -----------------------------------------------------

    function resetFilters() {

        periodSelect.value = "";
        classSelect.value = "";

        studentSelect.innerHTML =
            '<option value="">Select student</option>';

        students = [];
        currentResults = [];
        selectedStudent = null;
        selectedPeriod = null;

        resultsSection.classList.add("hidden");

        resultsTableBody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Select a student and load previous results.
                </td>
            </tr>
        `;

        saveCorrectionsButton.disabled = true;

        clearMessage();
    }

    // -----------------------------------------------------
    // EVENT LISTENERS
    // -----------------------------------------------------

    periodSelect.addEventListener("change", async function () {

        clearMessage();

        studentSelect.innerHTML =
            '<option value="">Select student</option>';

        resultsSection.classList.add("hidden");

        if (classSelect.value && periodSelect.value) {

            try {
                await loadStudents();
            } catch (error) {
                showMessage(error.message, "error");
            }
        }
    });

    classSelect.addEventListener("change", async function () {

        clearMessage();

        studentSelect.innerHTML =
            '<option value="">Select student</option>';

        resultsSection.classList.add("hidden");

        if (classSelect.value && periodSelect.value) {

            try {
                await loadStudents();
            } catch (error) {
                showMessage(error.message, "error");
            }
        }
    });

    studentSelect.addEventListener("change", function () {

        resultsSection.classList.add("hidden");
        currentResults = [];
        selectedStudent = null;
        selectedPeriod = null;

        saveCorrectionsButton.disabled = true;

        clearMessage();
    });

    loadResultsButton.addEventListener(
        "click",
        loadPreviousResults
    );

    saveCorrectionsButton.addEventListener(
        "click",
        saveCorrections
    );

    cancelCorrectionsButton.addEventListener(
        "click",
        cancelChanges
    );

    resetFiltersButton.addEventListener(
        "click",
        resetFilters
    );

    // -----------------------------------------------------
    // START PAGE
    // -----------------------------------------------------

    try {

        showMessage(
            "Checking administrator access...",
            "info"
        );

        await verifyAdmin();

        await loadAcademicPeriods();
        await loadClasses();

        showMessage(
            "Administrator verified. Select an academic period and class to begin.",
            "success"
        );

    } catch (error) {

        showMessage(error.message, "error");

        periodSelect.innerHTML =
            '<option value="">Access unavailable</option>';

        classSelect.innerHTML =
            '<option value="">Access unavailable</option>';

        loadResultsButton.disabled = true;
    }

});
