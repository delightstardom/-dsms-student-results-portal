
document.addEventListener("DOMContentLoaded", async () => {

    "use strict";

    // =====================================================
    // DSMS APPROVE GENERATED RESULTS
    // INDIVIDUAL STUDENT APPROVAL
    // =====================================================

    const db = window.dsmsSupabase;

    const $ = id => document.getElementById(id);

    const periodSelect = $("periodSelect");
    const classSelect = $("classSelect");
    const resultsTable = $("resultsTable");
    const pageMessage = $("pageMessage");
    const actionMessage = $("actionMessage");
    const approveButton = $("approveButton");
    const refreshButton = $("refreshButton");

    const studentCount = $("studentCount");
    const resultCount = $("resultCount");
    const approvedCount = $("approvedCount");

    let pendingResults = [];
    let selectedStudents = new Set();
    let approving = false;

    // =====================================================
    // SAFE HTML
    // =====================================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    // =====================================================
    // MESSAGES
    // =====================================================

    function showPageMessage(message, type = "") {
        pageMessage.className = "message " + type;
        pageMessage.textContent = message;
    }

    function showActionMessage(message, type = "") {
        actionMessage.className = "message " + type;
        actionMessage.textContent = message;
    }

    // =====================================================
    // TABLE SELECTION COLUMN
    // =====================================================

    function prepareTable() {

        const headerRow = resultsTable
            .closest("table")
            .querySelector("thead tr");

        if (!headerRow) {
            throw new Error("The results table heading could not be found.");
        }

        if (!$("selectAllStudents")) {

            const heading = document.createElement("th");

            heading.innerHTML = `
                <label style="display:flex;align-items:center;gap:7px;margin:0;color:white">
                    <input
                        type="checkbox"
                        id="selectAllStudents"
                        style="width:17px;height:17px;cursor:pointer"
                    >
                    Select All
                </label>
            `;

            headerRow.insertBefore(heading, headerRow.firstElementChild);
        }

        const selectAll = $("selectAllStudents");

        selectAll.addEventListener("change", function () {

            selectedStudents.clear();

            if (this.checked) {
                getUniqueStudents().forEach(student => {
                    selectedStudents.add(String(student.id));
                });
            }

            displayPendingResults();
            updateSelectionControls();
        });
    }

    // =====================================================
    // UNIQUE STUDENTS
    // =====================================================

    function getUniqueStudents() {

        const unique = new Map();

        pendingResults.forEach(result => {

            const student = result.students;

            if (!student || !result.student_id) return;

            const key = String(result.student_id);

            if (!unique.has(key)) {
                unique.set(key, {
                    id: key,
                    student_id: student.student_id,
                    full_name: student.full_name
                });
            }
        });

        return [...unique.values()];
    }

    // =====================================================
    // RESET DISPLAY
    // =====================================================

    function resetDisplay(message = "Select a session, term and class.") {

        pendingResults = [];
        selectedStudents.clear();

        resultsTable.innerHTML = `
            <tr>
                <td colspan="9">${escapeHTML(message)}</td>
            </tr>
        `;

        studentCount.textContent = "0";
        resultCount.textContent = "0";

        approveButton.disabled = true;

        const selectAll = $("selectAllStudents");

        if (selectAll) {
            selectAll.checked = false;
            selectAll.indeterminate = false;
        }
    }

    // =====================================================
    // UPDATE SELECTION CONTROLS
    // =====================================================

    function updateSelectionControls() {

        const students = getUniqueStudents();

        const selectedCount = selectedStudents.size;

        const selectAll = $("selectAllStudents");

        if (selectAll) {

            selectAll.checked =
                students.length > 0 &&
                selectedCount === students.length;

            selectAll.indeterminate =
                selectedCount > 0 &&
                selectedCount < students.length;
        }

        approveButton.disabled =
            selectedCount === 0 || approving;

        if (selectedCount > 0) {

            approveButton.textContent =
                `Approve Selected Students (${selectedCount})`;

        } else {

            approveButton.textContent =
                "Approve Selected Students' Results";
        }
    }

    // =====================================================
    // VERIFY ADMINISTRATOR
    // =====================================================

    async function verifyAdmin() {

        const { data: { user }, error } =
            await db.auth.getUser();

        if (error || !user) {
            window.location.href = "adml.html";
            return false;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (adminError || !admin) {

            await db.auth.signOut();

            window.location.href = "adml.html";

            return false;
        }

        return true;
    }

    // =====================================================
    // LOAD ACADEMIC PERIODS
    // =====================================================

    async function loadPeriods() {

        const { data, error } = await db
            .from("academic_periods")
            .select("academic_session, term, is_current")
            .order("created_at", { ascending: false });

        if (error) throw error;

        periodSelect.innerHTML = `
            <option value="">Select academic session and term</option>
        `;

        const seen = new Set();

        (data || []).forEach(period => {

            const session = period.academic_session;
            const term = period.term;

            const key = `${session}|||${term}`;

            if (!session || !term || seen.has(key)) return;

            seen.add(key);

            const option = document.createElement("option");

            option.value = key;
            option.textContent = `${session} - ${term}`;

            if (period.is_current) {
                option.dataset.current = "true";
            }

            periodSelect.appendChild(option);
        });

        const currentOption = [...periodSelect.options].find(
            option => option.dataset.current === "true"
        );

        if (currentOption) {
            periodSelect.value = currentOption.value;
        }
    }

    // =====================================================
    // LOAD CLASSES
    // =====================================================

    async function loadClasses() {

        const { data, error } = await db
            .from("classes")
            .select("class_name")
            .eq("is_active", true)
            .order("class_name");

        if (error) throw error;

        classSelect.innerHTML = `
            <option value="">Select class</option>
        `;

        const uniqueClasses = [...new Set(
            (data || [])
                .map(item => item.class_name)
                .filter(Boolean)
        )];

        uniqueClasses.forEach(className => {

            const option = document.createElement("option");

            option.value = className;
            option.textContent = className;

            classSelect.appendChild(option);
        });
    }

    // =====================================================
    // DISPLAY PENDING RESULTS
    // =====================================================

    function displayPendingResults() {

        if (!pendingResults.length) {
            resetDisplay("No pending results found.");
            return;
        }

        // Group results by student.
        const grouped = new Map();

        pendingResults.forEach(result => {

            const key = String(result.student_id);

            if (!grouped.has(key)) {
                grouped.set(key, []);
            }

            grouped.get(key).push(result);
        });

        let html = "";

        for (const [studentKey, results] of grouped) {

            const student = results[0].students || {};

            results.forEach((result, index) => {

                html += "<tr>";

                // One checkbox for the whole student.
                if (index === 0) {

                    html += `
                        <td rowspan="${results.length}" style="vertical-align:middle">
                            <input
                                type="checkbox"
                                class="studentApprovalCheckbox"
                                data-student-id="${escapeHTML(studentKey)}"
                                ${selectedStudents.has(studentKey) ? "checked" : ""}
                                style="width:18px;height:18px;cursor:pointer"
                            >
                        </td>

                        <td rowspan="${results.length}" style="vertical-align:middle">
                            ${escapeHTML(student.student_id)}
                        </td>

                        <td rowspan="${results.length}" style="vertical-align:middle">
                            <strong>${escapeHTML(student.full_name)}</strong>
                        </td>
                    `;
                }

                html += `
                    <td>${escapeHTML(result.subject)}</td>
                    <td>${escapeHTML(result.ca_score)}</td>
                    <td>${escapeHTML(result.exam_score)}</td>
                    <td>${escapeHTML(result.total_score ?? result.score)}</td>
                    <td>${escapeHTML(result.grade)}</td>
                    <td>${escapeHTML(result.remark)}</td>
                `;

                html += "</tr>";
            });
        }

        resultsTable.innerHTML = html;

        updateSelectionControls();
    }

    // =====================================================
    // CHECKBOX SELECTION
    // =====================================================

    resultsTable.addEventListener("change", function(event) {

        const checkbox = event.target.closest(
            ".studentApprovalCheckbox"
        );

        if (!checkbox) return;

        const studentId = checkbox.dataset.studentId;

        if (checkbox.checked) {

            selectedStudents.add(studentId);

        } else {

            selectedStudents.delete(studentId);
        }

        updateSelectionControls();
    });

    // =====================================================
    // LOAD PENDING RESULTS
    // =====================================================

    async function loadPendingResults() {

        showActionMessage("");

        approvedCount.textContent = "0";

        const periodValue = periodSelect.value;
        const className = classSelect.value;

        if (!periodValue || !className) {
            resetDisplay();
            return;
        }

        const [session, term] = periodValue.split("|||");

        approveButton.disabled = true;
        refreshButton.disabled = true;

        resultsTable.innerHTML = `
            <tr>
                <td colspan="9">Loading results...</td>
            </tr>
        `;

        selectedStudents.clear();

        const { data, error } = await db
            .from("results")
            .select(`
                id,
                student_id,
                subject,
                ca_score,
                exam_score,
                score,
                total_score,
                grade,
                remark,
                approved,
                students!inner (
                    student_id,
                    full_name,
                    class_name,
                    deleted_at
                )
            `)
            .eq("academic_session", session)
            .eq("term", term)
            .eq("assessment_type", "full_term")
            .eq("approved", false)
            .eq("students.class_name", className)
            .is("students.deleted_at", null)
            .order("subject", { ascending: true });

        refreshButton.disabled = false;

        if (error) {

            resetDisplay("Could not load results.");

            showActionMessage(error.message, "error");

            return;
        }

        pendingResults = data || [];

        pendingResults.sort((a, b) => {

            const nameA = a.students?.full_name || "";
            const nameB = b.students?.full_name || "";

            return nameA.localeCompare(nameB) ||
                (a.subject || "").localeCompare(b.subject || "");
        });

        const uniqueStudents = getUniqueStudents();

        studentCount.textContent = uniqueStudents.length;

        resultCount.textContent = pendingResults.length;

        if (!pendingResults.length) {

            resetDisplay(
                "No pending results found for this class and academic period. Results may already be approved or not yet generated."
            );

            return;
        }

        displayPendingResults();

        showActionMessage(
            `${pendingResults.length} pending subject results belonging to ${uniqueStudents.length} students. Tick the students whose results you want to approve.`,
            "success"
        );
    }

    // =====================================================
    // APPROVE SELECTED STUDENTS ONLY
    // =====================================================

    async function approveResults() {

        if (approving) return;

        if (!pendingResults.length) {

            showActionMessage(
                "There are no pending results to approve.",
                "error"
            );

            return;
        }

        const selectedIds = [...selectedStudents];

        if (!selectedIds.length) {

            showActionMessage(
                "Please tick at least one student.",
                "error"
            );

            return;
        }

        const selectedResults = pendingResults.filter(result =>
            selectedStudents.has(String(result.student_id))
        );

        const selectedNames = getUniqueStudents()
            .filter(student => selectedStudents.has(student.id))
            .map(student => student.full_name);

        const confirmation = window.confirm(
            `You are about to approve the results of ${selectedIds.length} selected student(s).\n\n${selectedNames.join("\n")}\n\nTotal subject results to approve: ${selectedResults.length}\n\nOnly these selected students will be approved. Unticked students will remain unapproved.\n\nDo you want to continue?`
        );

        if (!confirmation) return;

        const resultIds = selectedResults.map(result => result.id);

        if (!resultIds.length) {

            showActionMessage(
                "No pending subject results were found for the selected students.",
                "error"
            );

            return;
        }

        approving = true;

        approveButton.disabled = true;
        refreshButton.disabled = true;

        showActionMessage(
            "Approving selected students' results. Please wait...",
            ""
        );

        try {

            const { data, error } = await db
                .from("results")
                .update({ approved: true })
                .in("id", resultIds)
                .eq("approved", false)
                .select("id");

            if (error) throw error;

            const numberApproved = (data || []).length;

            approvedCount.textContent = numberApproved;

            if (numberApproved !== resultIds.length) {

                showActionMessage(
                    `Only ${numberApproved} of ${resultIds.length} subject results were approved. Please refresh and check the remaining results.`,
                    "error"
                );

            } else {

                showActionMessage(
                    `Success! ${selectedIds.length} student(s) and ${numberApproved} subject results have been approved. Unticked students remain unapproved.`,
                    "success"
                );
            }

            // Reload remaining pending results.
            await loadPendingResults();

            // Restore approval count after reload.
            approvedCount.textContent = numberApproved;

        } catch (error) {

            console.error("DSMS approval error:", error);

            showActionMessage(
                "Approval failed: " + error.message,
                "error"
            );

        } finally {

            approving = false;

            refreshButton.disabled = false;

            updateSelectionControls();
        }
    }

    // =====================================================
    // EVENT LISTENERS
    // =====================================================

    periodSelect.addEventListener("change", loadPendingResults);

    classSelect.addEventListener("change", loadPendingResults);

    refreshButton.addEventListener("click", loadPendingResults);

    approveButton.addEventListener("click", approveResults);

    // =====================================================
    // START PAGE
    // =====================================================

    try {

        if (!db) {
            throw new Error(
                "Supabase connection was not found. Check supabase.js."
            );
        }

        prepareTable();

        const authorised = await verifyAdmin();

        if (!authorised) return;

        await Promise.all([
            loadPeriods(),
            loadClasses()
        ]);

        showPageMessage(
            "Select the academic period and class to review pending results.",
            "success"
        );

        if (periodSelect.value && classSelect.value) {
            await loadPendingResults();
        }

    } catch (error) {

        console.error("DSMS approval page error:", error);

        showPageMessage(
            error.message || "The approval page could not be loaded.",
            "error"
        );
    }

});
