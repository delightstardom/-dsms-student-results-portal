
// ==============================================
// DSMS RESULTS PORTAL
// ALL STUDENTS' RESULTS
// ADMIN APPROVAL + INDIVIDUAL CORRECTION LINK
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const loadResultsButton = $("loadResultsButton");
    const refreshButton = $("refreshButton");
    const selectAllButton = $("selectAllButton");
    const approveButton = $("approveButton");

    const resultsTable = $("resultsTable");
    const pageMessage = $("pageMessage");
    const actionMessage = $("actionMessage");

    const studentCount = $("studentCount");
    const resultCount = $("resultCount");
    const approvedCount = $("approvedCount");
    const pendingCount = $("pendingCount");

    let currentStudents = [];
    let currentResults = [];
    let groupedStudents = [];

    // ------------------------------------------
    // MESSAGE DISPLAY
    // ------------------------------------------

    function showMessage(element, message, type = "info") {
        element.textContent = message;
        element.className = "message " + type;
    }

    function clearMessage(element) {
        element.textContent = "";
        element.className = "message";
    }

    // ------------------------------------------
    // HTML ESCAPING
    // ------------------------------------------

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // ------------------------------------------
    // ADMIN AUTHENTICATION
    // ------------------------------------------

    async function verifyAdmin() {

        if (!db) {
            throw new Error(
                "Supabase connection not found. Check supabase.js."
            );
        }

        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = "index.html";
            return false;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", authData.user.id)
            .maybeSingle();

        if (adminError || !admin) {
            alert("Administrator access required.");
            window.location.href = "index.html";
            return false;
        }

        return true;
    }

    // ------------------------------------------
    // LOAD ACADEMIC PERIODS
    // ------------------------------------------

    async function loadPeriods() {

        periodSelect.innerHTML =
            '<option value="">Loading academic periods...</option>';

        const { data, error } = await db
            .from("academic_periods")
            .select("id, academic_session, term")
            .order("academic_session", { ascending: false })
            .order("term");

        if (error) {
            throw error;
        }

        periodSelect.innerHTML =
            '<option value="">Select Academic Period</option>';

        (data || []).forEach(period => {

            const option = document.createElement("option");

            option.value = period.id;

            option.textContent =
                period.academic_session + " - " + period.term;

            periodSelect.appendChild(option);
        });
    }

    // ------------------------------------------
    // LOAD CLASSES
    // ------------------------------------------

    async function loadClasses() {

        classSelect.innerHTML =
            '<option value="">Loading classes...</option>';

        const { data, error } = await db
            .from("classes")
            .select("id, class_name")
            .eq("is_active", true)
            .order("class_name");

        if (error) {
            throw error;
        }

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        (data || []).forEach(item => {

            const option = document.createElement("option");

            option.value = item.class_name;
            option.textContent = item.class_name;

            classSelect.appendChild(option);
        });
    }

    // ------------------------------------------
    // RESET SUMMARY
    // ------------------------------------------

    function resetSummary() {

        studentCount.textContent = "0";
        resultCount.textContent = "0";
        approvedCount.textContent = "0";
        pendingCount.textContent = "0";

        groupedStudents = [];
        currentStudents = [];
        currentResults = [];

        approveButton.disabled = true;
    }

    // ------------------------------------------
    // LOAD CLASS RESULTS
    // ------------------------------------------

    async function loadResults() {

        clearMessage(pageMessage);
        clearMessage(actionMessage);

        const periodId = periodSelect.value;
        const className = classSelect.value;

        if (!periodId || !className) {
            showMessage(
                pageMessage,
                "Please select both academic period and class.",
                "error"
            );
            return;
        }

        resetSummary();

        resultsTable.innerHTML = `
            <tr>
                <td colspan="9" class="empty">
                    Loading students' results...
                </td>
            </tr>
        `;

        loadResultsButton.disabled = true;
        refreshButton.disabled = true;

        try {

            // Get selected academic period.
            const { data: period, error: periodError } = await db
                .from("academic_periods")
                .select("academic_session, term")
                .eq("id", periodId)
                .single();

            if (periodError) {
                throw periodError;
            }

            // Get students in selected class.
            const { data: students, error: studentError } = await db
                .from("students")
                .select(
                    "id, student_id, full_name, class_name, department, status"
                )
                .eq("class_name", className)
                .is("deleted_at", null)
                .order("full_name");

            if (studentError) {
                throw studentError;
            }

            currentStudents = students || [];

            if (!currentStudents.length) {

                resultsTable.innerHTML = `
                    <tr>
                        <td colspan="9" class="empty">
                            No students were found in this class.
                        </td>
                    </tr>
                `;

                showMessage(
                    pageMessage,
                    "No students found in the selected class.",
                    "info"
                );

                return;
            }

            const studentIds = currentStudents.map(student => student.id);

            // Get full-term results for these students.
            const { data: results, error: resultError } = await db
                .from("results")
                .select(
                    "id, student_id, subject, score, total_score, grade, remark, approved, assessment_type"
                )
                .in("student_id", studentIds)
                .eq("academic_session", period.academic_session)
                .eq("term", period.term)
                .eq("assessment_type", "full_term");

            if (resultError) {
                throw resultError;
            }

            currentResults = results || [];

            // Group results by student.
            groupedStudents = currentStudents.map(student => {

                const studentResults = currentResults.filter(
                    result => result.student_id === student.id
                );

                const approved = studentResults.filter(
                    result => result.approved === true
                );

                const pending = studentResults.filter(
                    result => result.approved !== true
                );

                return {
                    student,
                    results: studentResults,
                    approved,
                    pending
                };
            });

            renderResults();

            showMessage(
                pageMessage,
                "Results loaded successfully.",
                "success"
            );

        } catch (error) {

            console.error("Load results error:", error);

            resultsTable.innerHTML = `
                <tr>
                    <td colspan="9" class="empty">
                        Unable to load results.
                    </td>
                </tr>
            `;

            showMessage(
                pageMessage,
                error.message || "Unable to load results.",
                "error"
            );

        } finally {

            loadResultsButton.disabled = false;
            refreshButton.disabled = false;
        }
    }

    // ------------------------------------------
    // DISPLAY RESULTS
    // ------------------------------------------

    function renderResults() {

        let totalResults = 0;
        let totalApproved = 0;
        let totalPending = 0;

        groupedStudents.forEach(group => {

            totalResults += group.results.length;
            totalApproved += group.approved.length;
            totalPending += group.pending.length;
        });

        studentCount.textContent = groupedStudents.length;
        resultCount.textContent = totalResults;
        approvedCount.textContent = totalApproved;
        pendingCount.textContent = totalPending;

        if (!groupedStudents.length) {

            resultsTable.innerHTML = `
                <tr>
                    <td colspan="9" class="empty">
                        No students found.
                    </td>
                </tr>
            `;

            approveButton.disabled = true;
            return;
        }

        resultsTable.innerHTML = groupedStudents.map(group => {

            const student = group.student;

            const canApprove = group.pending.length > 0;

            const statusText = group.results.length === 0
                ? "No Results"
                : canApprove
                    ? "Pending"
                    : "Approved";

            const statusClass = canApprove ? "pending" : "approved";

            const correctionUrl =
                "correct-results.html?student_id=" +
                encodeURIComponent(student.student_id) +
                "&period_id=" +
                encodeURIComponent(periodSelect.value) +
                "&class_name=" +
                encodeURIComponent(student.class_name);

            return `
                <tr>
                    <td>
                        ${
                            canApprove
                                ? `<input
                                    type="checkbox"
                                    class="studentApprovalCheckbox"
                                    value="${escapeHTML(student.id)}"
                                    style="width:18px;height:18px;"
                                >`
                                : `<span style="color:#9aa4b3;">—</span>`
                        }
                    </td>

                    <td>
                        <strong>${escapeHTML(student.full_name)}</strong>
                        <br>
                        <span class="status ${statusClass}">
                            ${statusText}
                        </span>
                    </td>

                    <td>${escapeHTML(student.student_id)}</td>

                    <td>${escapeHTML(student.class_name)}</td>

                    <td>${escapeHTML(student.department || "—")}</td>

                    <td>${group.results.length}</td>

                    <td>${group.approved.length}</td>

                    <td>${group.pending.length}</td>

                    <td>
                        <a
                            class="correct-link"
                            href="${correctionUrl}"
                        >
                            Edit / Correct
                        </a>
                    </td>
                </tr>
            `;

        }).join("");

        approveButton.disabled = true;

        document
            .querySelectorAll(".studentApprovalCheckbox")
            .forEach(checkbox => {
                checkbox.addEventListener("change", updateApproveButton);
            });
    }

    // ------------------------------------------
    // SELECT ALL PENDING STUDENTS
    // ------------------------------------------

    function selectAllPending() {

        document
            .querySelectorAll(".studentApprovalCheckbox")
            .forEach(checkbox => {
                checkbox.checked = true;
            });

        updateApproveButton();
    }

    // ------------------------------------------
    // APPROVE BUTTON STATE
    // ------------------------------------------

    function updateApproveButton() {

        const selected = document.querySelectorAll(
            ".studentApprovalCheckbox:checked"
        );

        approveButton.disabled = selected.length === 0;

        approveButton.textContent = selected.length
            ? `Approve Selected (${selected.length})`
            : "Approve Selected";
    }

    // ------------------------------------------
    // APPROVE SELECTED STUDENTS
    // ------------------------------------------

    async function approveSelected() {

        clearMessage(actionMessage);

        const selectedIds = Array.from(
            document.querySelectorAll(
                ".studentApprovalCheckbox:checked"
            )
        ).map(checkbox => checkbox.value);

        if (!selectedIds.length) {
            showMessage(
                actionMessage,
                "Select at least one student with pending results.",
                "error"
            );
            return;
        }

        const resultsToApprove = currentResults.filter(result =>
            selectedIds.includes(result.student_id) &&
            result.approved !== true
        );

        if (!resultsToApprove.length) {
            showMessage(
                actionMessage,
                "There are no pending results to approve.",
                "info"
            );
            return;
        }

        const confirmed = confirm(
            "You are about to approve " +
            resultsToApprove.length +
            " pending subject result(s) for the selected student(s). Continue?"
        );

        if (!confirmed) return;

        approveButton.disabled = true;
        selectAllButton.disabled = true;

        try {

            const resultIds = resultsToApprove.map(result => result.id);

            const { error } = await db
                .from("results")
                .update({ approved: true })
                .in("id", resultIds);

            if (error) {
                throw error;
            }

            showMessage(
                actionMessage,
                "Selected students' pending results have been approved.",
                "success"
            );

            await loadResults();

        } catch (error) {

            console.error("Approval error:", error);

            showMessage(
                actionMessage,
                error.message || "Unable to approve selected results.",
                "error"
            );

        } finally {

            approveButton.disabled = false;
            selectAllButton.disabled = false;
        }
    }

    // ------------------------------------------
    // EVENT LISTENERS
    // ------------------------------------------

    loadResultsButton.addEventListener("click", loadResults);

    refreshButton.addEventListener("click", loadResults);

    selectAllButton.addEventListener("click", selectAllPending);

    approveButton.addEventListener("click", approveSelected);

    // ------------------------------------------
    // START PAGE
    // ------------------------------------------

    try {

        const isAdmin = await verifyAdmin();

        if (!isAdmin) return;

        await Promise.all([
            loadPeriods(),
            loadClasses()
        ]);

    } catch (error) {

        console.error("Page initialisation error:", error);

        showMessage(
            pageMessage,
            error.message || "Unable to initialise this page.",
            "error"
        );
    }

});
