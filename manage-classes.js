
document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    // ==========================================
    // DSMS MANAGE SUBJECTS
    // BULK REGISTRATION VERSION
    // ==========================================

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const subjectForm = $("subjectForm");
    const subjectTable = $("subjectTable");
    const message = $("message");
    const saveButton = $("saveButton");
    const classId = $("classId");
    const filterClass = $("filterClass");
    const subjectUuid = $("subjectUuid");
    const subjectNames = $("subjectNames");
    const cancelButton = $("cancelButton");
    const totalSubjects = $("totalSubjects");
    const activeSubjects = $("activeSubjects");
    const inactiveSubjects = $("inactiveSubjects");
    const searchSubject = $("searchSubject");
    const departmentWrap = $("departmentWrap");
    const departmentSelect = $("departmentSelect");
    const formHeading = $("formHeading");
    const refreshButton = $("refreshButton");

    let classes = [];
    let displayedSubjects = [];
    let editingAssignmentId = null;

    // ==========================================
    // MESSAGE
    // ==========================================

    function showMessage(text, type = "info") {
        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;
    }

    function clearMessage() {
        if (!message) return;

        message.textContent = "";
        message.className = "message";
    }

    function setClassLoadingText(text) {
        [classId, filterClass].forEach(select => {
            if (!select) return;

            select.innerHTML = "";

            const option = document.createElement("option");
            option.value = "";
            option.textContent = text;

            select.appendChild(option);
        });
    }

    // ==========================================
    // CHECK HTML ELEMENTS
    // ==========================================

    const requiredElements = [
        ["subjectForm", subjectForm],
        ["subjectTable", subjectTable],
        ["classId", classId],
        ["filterClass", filterClass],
        ["subjectNames", subjectNames],
        ["departmentWrap", departmentWrap],
        ["departmentSelect", departmentSelect]
    ];

    const missingElements = requiredElements
        .filter(item => !item[1])
        .map(item => item[0]);

    if (missingElements.length) {
        setClassLoadingText("Page elements missing");

        showMessage(
            "Missing HTML elements: " +
            missingElements.join(", ") +
            ". Make sure you replaced manage-subjects.html.",
            "error"
        );

        console.error("Missing elements:", missingElements);
        return;
    }

    if (!db) {
        setClassLoadingText("Supabase unavailable");

        showMessage(
            "Supabase connection not found. Check supabase.js.",
            "error"
        );

        return;
    }

    // ==========================================
    // HELPERS
    // ==========================================

    function normalise(value) {
        return String(value || "")
            .trim()
            .replace(/\s+/g, " ")
            .toLowerCase();
    }

    function isSSS(name) {
        return normalise(name).startsWith("sss");
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function departmentLabel(value) {
        return value || "All Departments";
    }

    function isYoruba(name) {
        return normalise(name) === "yoruba";
    }

    // ==========================================
    // ADMIN VERIFICATION
    // ==========================================

    async function verifyAdmin() {
        try {
            const { data, error } = await db.auth.getUser();

            if (error) throw error;

            if (!data?.user) {
                showMessage(
                    "Please log in as administrator.",
                    "error"
                );
                return false;
            }

            const { data: admin, error: adminError } = await db
                .from("admin_users")
                .select("user_id")
                .eq("user_id", data.user.id)
                .maybeSingle();

            if (adminError) throw adminError;

            if (!admin) {
                showMessage(
                    "Administrator access could not be verified.",
                    "error"
                );
                return false;
            }

            return true;

        } catch (error) {
            console.error("Admin verification:", error);

            showMessage(
                "Admin verification failed: " + error.message,
                "error"
            );

            return false;
        }
    }

    // ==========================================
    // LOAD CLASSES
    // ==========================================

    function fillClassSelect(select, placeholder) {
        select.innerHTML = "";

        const first = document.createElement("option");
        first.value = "";
        first.textContent = placeholder;

        select.appendChild(first);

        classes.forEach(item => {
            const option = document.createElement("option");

            option.value = item.id;
            option.textContent = item.class_name;

            select.appendChild(option);
        });
    }

    async function loadClasses() {
        setClassLoadingText("Loading classes...");

        try {
            const { data, error } = await db
                .from("classes")
                .select("id, class_name, is_active")
                .eq("is_active", true)
                .order("class_name");

            if (error) throw error;

            classes = data || [];

            if (!classes.length) {
                setClassLoadingText("No active classes found");

                showMessage(
                    "No active classes were found.",
                    "error"
                );

                return false;
            }

            fillClassSelect(classId, "Select Class");
            fillClassSelect(filterClass, "Select Class");

            console.log("DSMS classes loaded:", classes);

            return true;

        } catch (error) {
            console.error("Class loading error:", error);

            setClassLoadingText("Could not load classes");

            showMessage(
                "Class loading error: " + error.message,
                "error"
            );

            return false;
        }
    }

    // ==========================================
    // DEPARTMENT FIELD
    // ==========================================

    function updateDepartmentField() {
        const selected = classes.find(
            item => item.id === classId.value
        );

        const show = !!selected && isSSS(selected.class_name);

        departmentWrap.classList.toggle("hidden", !show);
        departmentSelect.required = show;

        if (!show) {
            departmentSelect.value = "";
        }
    }

    // ==========================================
    // RESET FORM
    // ==========================================

    function resetForm() {
        subjectForm.reset();

        subjectUuid.value = "";
        editingAssignmentId = null;

        formHeading.textContent = "Register Class Subjects";

        saveButton.textContent = "Save All Subjects";
        saveButton.disabled = false;

        cancelButton.classList.add("hidden");

        updateDepartmentField();
    }

    // ==========================================
    // STATISTICS
    // ==========================================

    function updateStats(rows) {
        totalSubjects.textContent = rows.length;

        const activeCount = rows.filter(row =>
            row.is_active !== false &&
            normalise(row.status) !== "inactive"
        ).length;

        activeSubjects.textContent = activeCount;
        inactiveSubjects.textContent = rows.length - activeCount;
    }

    // ==========================================
    // LOAD SUBJECTS
    // ==========================================

    async function loadSubjects() {
        clearMessage();

        const selectedClassId = filterClass.value;

        if (!selectedClassId) {
            subjectTable.innerHTML =
                '<tr><td colspan="6">Select a class to view subjects.</td></tr>';

            displayedSubjects = [];
            updateStats([]);
            return;
        }

        const selectedClass = classes.find(
            item => item.id === selectedClassId
        );

        if (!selectedClass) return;

        try {
            let rows = [];

            if (isSSS(selectedClass.class_name)) {

                const { data: assignments, error: assignmentError } =
                    await db
                        .from("class_subjects")
                        .select("id, class_name, department, subject_id")
                        .eq("class_name", selectedClass.class_name);

                if (assignmentError) throw assignmentError;

                const ids = [
                    ...new Set(
                        (assignments || []).map(item => item.subject_id)
                    )
                ];

                if (ids.length) {
                    const { data: subjects, error: subjectError } =
                        await db
                            .from("subjects")
                            .select(
                                "id, subject_name, class_id, is_active, status, created_at"
                            )
                            .eq("class_id", selectedClassId)
                            .in("id", ids)
                            .order("subject_name");

                    if (subjectError) throw subjectError;

                    const subjectMap = new Map(
                        (subjects || []).map(item => [item.id, item])
                    );

                    rows = (assignments || [])
                        .map(assignment => {
                            const subject = subjectMap.get(
                                assignment.subject_id
                            );

                            if (!subject) return null;

                            return {
                                ...subject,
                                assignment_id: assignment.id,
                                department: assignment.department
                            };
                        })
                        .filter(Boolean);
                }

            } else {

                const { data: subjects, error } = await db
                    .from("subjects")
                    .select(
                        "id, subject_name, class_id, is_active, status, created_at"
                    )
                    .eq("class_id", selectedClassId)
                    .order("subject_name");

                if (error) throw error;

                rows = (subjects || []).map(subject => ({
                    ...subject,
                    assignment_id: null,
                    department: null
                }));
            }

            displayedSubjects = rows;

            updateStats(rows);
            renderSubjects();

        } catch (error) {
            console.error("Subject loading error:", error);

            showMessage(
                "Could not load subjects: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // DISPLAY SUBJECTS
    // ==========================================

    function renderSubjects() {
        const search = normalise(searchSubject?.value || "");

        const rows = displayedSubjects.filter(row =>
            normalise(row.subject_name).includes(search)
        );

        if (!rows.length) {
            subjectTable.innerHTML =
                '<tr><td colspan="6">No subjects found for this class.</td></tr>';
            return;
        }

        subjectTable.innerHTML = rows.map((row, index) => {
            const isActive =
                row.is_active !== false &&
                normalise(row.status) !== "inactive";

            const className =
                classes.find(item => item.id === row.class_id)?.class_name || "";

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(row.subject_name)}</td>
                    <td>${escapeHTML(className)}</td>
                    <td>${escapeHTML(departmentLabel(row.department))}</td>
                    <td>${isActive ? "Active" : "Inactive"}</td>
                    <td>
                        <div class="actions">
                            <button type="button"
                                class="gold"
                                data-action="edit"
                                data-id="${row.id}"
                                data-assignment="${row.assignment_id || ""}">
                                Edit
                            </button>

                            <button type="button"
                                class="${isActive ? "red" : "green"}"
                                data-action="toggle"
                                data-id="${row.id}">
                                ${isActive ? "Deactivate" : "Activate"}
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // ==========================================
    // FIND EXISTING SUBJECT
    // ==========================================

    async function findExistingSubject(classID, name) {
        const { data, error } = await db
            .from("subjects")
            .select("id, subject_name")
            .eq("class_id", classID)
            .ilike("subject_name", name)
            .limit(1);

        if (error) throw error;

        return data?.[0] || null;
    }

    // ==========================================
    // CHECK DEPARTMENT ASSIGNMENT
    // ==========================================

    async function assignmentExists(className, subjectID, department) {
        let query = db
            .from("class_subjects")
            .select("id")
            .eq("class_name", className)
            .eq("subject_id", subjectID);

        if (department === null) {
            query = query.is("department", null);
        } else {
            query = query.eq("department", department);
        }

        const { data, error } = await query.limit(1);

        if (error) throw error;

        return !!(data && data.length);
    }

    // ==========================================
    // ADD ONE SUBJECT
    // ==========================================

    async function addOneSubject(name, selectedClass, department) {
        const sss = isSSS(selectedClass.class_name);

        // Yoruba must not be assigned to Science or ALL.
        if (sss && isYoruba(name)) {
            if (!["Arts", "Commercial"].includes(department)) {
                return {
                    success: false,
                    message: "Yoruba is only allowed for Arts and Commercial."
                };
            }
        }

        let existing = await findExistingSubject(
            selectedClass.id,
            name
        );

        let subjectID;

        if (existing) {
            subjectID = existing.id;
        } else {
            const { data: created, error } = await db
                .from("subjects")
                .insert({
                    subject_name: name,
                    class_id: selectedClass.id,
                    is_active: true,
                    status: "active"
                })
                .select("id")
                .single();

            if (error) throw error;

            subjectID = created.id;
        }

        // Non-SSS subjects are registered directly in subjects.
        if (!sss) {
            if (existing) {
                return {
                    success: false,
                    message: `${name}: already exists in this class.`
                };
            }

            return {
                success: true,
                message: `${name}: registered successfully.`
            };
        }

        // SSS subject: allow the same subject record to be
        // assigned to different departments.
        const alreadyAssigned = await assignmentExists(
            selectedClass.class_name,
            subjectID,
            department
        );

        if (alreadyAssigned) {
            return {
                success: false,
                message: `${name}: already assigned to ${department || "All Departments"}.`
            };
        }

        // Do not allow a common subject assignment to overlap
        // with department-specific assignments.
        if (department === null) {
            const { data: otherAssignments, error } = await db
                .from("class_subjects")
                .select("id, department")
                .eq("class_name", selectedClass.class_name)
                .eq("subject_id", subjectID);

            if (error) throw error;

            if (otherAssignments?.length) {
                return {
                    success: false,
                    message: `${name}: already has department-specific assignments. Do not add it as All Departments.`
                };
            }
        } else {
            const { data: commonAssignment, error } = await db
                .from("class_subjects")
                .select("id")
                .eq("class_name", selectedClass.class_name)
                .eq("subject_id", subjectID)
                .is("department", null)
                .limit(1);

            if (error) throw error;

            if (commonAssignment?.length) {
                return {
                    success: false,
                    message: `${name}: already assigned to All Departments.`
                };
            }
        }

        const { error: assignmentError } = await db
            .from("class_subjects")
            .insert({
                class_name: selectedClass.class_name,
                department: department,
                subject_id: subjectID
            });

        if (assignmentError) throw assignmentError;

        return {
            success: true,
            message: `${name}: assigned to ${department || "All Departments"}.`
        };
    }

    // ==========================================
    // BULK SAVE SUBJECTS
    // ==========================================

    async function saveSubjects(event) {
        event.preventDefault();
        clearMessage();

        const selectedClass = classes.find(
            item => item.id === classId.value
        );

        if (!selectedClass) {
            showMessage("Please select a class first.", "error");
            return;
        }

        if (subjectUuid.value) {
            await updateExistingSubject(selectedClass);
            return;
        }

        const names = [
            ...new Set(
                subjectNames.value
                    .split(/\r?\n/)
                    .map(name => name.trim().replace(/\s+/g, " "))
                    .filter(Boolean)
                    .filter((name, index, array) =>
                        array.findIndex(item =>
                            normalise(item) === normalise(name)
                        ) === index
                    )
            )
        ];

        if (!names.length) {
            showMessage(
                "Enter at least one subject name.",
                "error"
            );
            return;
        }

        const sss = isSSS(selectedClass.class_name);

        let department = null;

        if (sss) {
            if (!departmentSelect.value) {
                showMessage(
                    "Select an SSS department first.",
                    "error"
                );
                return;
            }

            department = departmentSelect.value === "ALL"
                ? null
                : departmentSelect.value;
        }

        // Yoruba cannot be registered for Science or ALL.
        if (
            sss &&
            names.some(isYoruba) &&
            !["Arts", "Commercial"].includes(department)
        ) {
            showMessage(
                "Yoruba is only for Arts and Commercial. Select Arts or Commercial to register it.",
                "error"
            );
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving Subjects...";

        let successful = 0;
        let failed = 0;
        const reports = [];

        try {
            for (const name of names) {
                try {
                    const result = await addOneSubject(
                        name,
                        selectedClass,
                        department
                    );

                    reports.push(result.message);

                    if (result.success) {
                        successful++;
                    } else {
                        failed++;
                    }

                } catch (error) {
                    failed++;

                    reports.push(
                        `${name}: ERROR - ${error.message}`
                    );

                    console.error("Subject save error:", name, error);
                }
            }

            subjectNames.value = "";

            filterClass.value = selectedClass.id;

            await loadSubjects();

            showMessage(
                `Bulk registration completed. Successful: ${successful}. Not added: ${failed}. Details: ${reports.join(" | ")}`,
                failed ? "info" : "success"
            );

            // Keep selected class and department ready for
            // the next batch of subjects.
            classId.value = selectedClass.id;
            updateDepartmentField();

            if (sss) {
                departmentSelect.value =
                    department === null ? "ALL" : department;
            }

        } catch (error) {
            console.error("Bulk registration error:", error);

            showMessage(
                "Bulk registration failed: " + error.message,
                "error"
            );

        } finally {
            saveButton.disabled = false;
            saveButton.textContent = "Save All Subjects";
        }
    }

    // ==========================================
    // UPDATE EXISTING SUBJECT
    // ==========================================

    async function updateExistingSubject(selectedClass) {
        const name = subjectNames.value.trim().replace(/\s+/g, " ");

        if (!name) {
            showMessage("Enter the subject name.", "error");
            return;
        }

        const sss = isSSS(selectedClass.class_name);

        let department = null;

        if (sss) {
            if (!departmentSelect.value) {
                showMessage("Select a department.", "error");
                return;
            }

            department = departmentSelect.value === "ALL"
                ? null
                : departmentSelect.value;
        }

        if (
            sss &&
            isYoruba(name) &&
            !["Arts", "Commercial"].includes(department)
        ) {
            showMessage(
                "Yoruba is only allowed for Arts and Commercial.",
                "error"
            );
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Updating...";

        try {
            const { data: duplicates, error: duplicateError } = await db
                .from("subjects")
                .select("id")
                .eq("class_id", selectedClass.id)
                .ilike("subject_name", name)
                .neq("id", subjectUuid.value);

            if (duplicateError) throw duplicateError;

            if (duplicates?.length) {
                throw new Error(
                    "Another subject with this name already exists in this class."
                );
            }

            const { error: updateError } = await db
                .from("subjects")
                .update({
                    subject_name: name
                })
                .eq("id", subjectUuid.value);

            if (updateError) throw updateError;

            if (sss) {
                if (!editingAssignmentId) {
                    throw new Error("SSS assignment could not be identified.");
                }

                // Check for duplicate assignment before changing.
                const alreadyAssigned = await assignmentExists(
                    selectedClass.class_name,
                    subjectUuid.value,
                    department
                );

                const currentRow = displayedSubjects.find(
                    item => item.assignment_id === editingAssignmentId
                );

                const sameDepartment =
                    currentRow &&
                    (currentRow.department || null) === department;

                if (alreadyAssigned && !sameDepartment) {
                    throw new Error(
                        "This subject is already assigned to that department."
                    );
                }

                const { error: assignmentError } = await db
                    .from("class_subjects")
                    .update({
                        department: department
                    })
                    .eq("id", editingAssignmentId);

                if (assignmentError) throw assignmentError;
            }

            const savedClassId = selectedClass.id;

            resetForm();

            filterClass.value = savedClassId;

            await loadSubjects();

            showMessage(
                "Subject updated successfully.",
                "success"
            );

        } catch (error) {
            console.error("Update subject error:", error);

            showMessage(
                "Could not update subject: " + error.message,
                "error"
            );

        } finally {
            saveButton.disabled = false;
            saveButton.textContent = "Save All Subjects";
        }
    }

    // ==========================================
    // EDIT SUBJECT
    // ==========================================

    function editSubject(id, assignmentId) {
        const row = displayedSubjects.find(item =>
            item.id === id &&
            String(item.assignment_id || "") ===
            String(assignmentId || "")
        );

        if (!row) {
            showMessage(
                "Subject record not found. Refresh and try again.",
                "error"
            );
            return;
        }

        subjectUuid.value = row.id;
        subjectNames.value = row.subject_name;
        classId.value = row.class_id;

        editingAssignmentId = row.assignment_id;

        updateDepartmentField();

        const selectedClass = classes.find(
            item => item.id === row.class_id
        );

        if (selectedClass && isSSS(selectedClass.class_name)) {
            departmentSelect.value = row.department || "ALL";
        }

        formHeading.textContent = "Edit Subject";
        saveButton.textContent = "Update Subject";
        cancelButton.classList.remove("hidden");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    // ==========================================
    // ACTIVATE / DEACTIVATE
    // ==========================================

    async function toggleSubject(id) {
        const row = displayedSubjects.find(
            item => item.id === id
        );

        if (!row) return;

        const isActive =
            row.is_active !== false &&
            normalise(row.status) !== "inactive";

        const newStatus = isActive ? "inactive" : "active";

        if (!confirm(
            `${isActive ? "Deactivate" : "Activate"} ${row.subject_name}?`
        )) {
            return;
        }

        try {
            const { error } = await db
                .from("subjects")
                .update({
                    is_active: !isActive,
                    status: newStatus
                })
                .eq("id", id);

            if (error) throw error;

            showMessage(
                `${row.subject_name} has been ${newStatus}.`,
                "success"
            );

            await loadSubjects();

        } catch (error) {
            console.error("Subject status error:", error);

            showMessage(
                "Could not update subject status: " + error.message,
                "error"
            );
        }
    }

    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    subjectForm.addEventListener("submit", saveSubjects);

    classId.addEventListener("change", function () {
        resetForm();
        updateDepartmentField();
    });

    filterClass.addEventListener("change", async function () {
        resetForm();
        await loadSubjects();
    });

    searchSubject?.addEventListener("input", renderSubjects);

    cancelButton?.addEventListener("click", function () {
        resetForm();
        clearMessage();
    });

    refreshButton?.addEventListener("click", loadSubjects);

    subjectTable.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === "edit") {
            editSubject(id, button.dataset.assignment);
        }

        if (action === "toggle") {
            await toggleSubject(id);
        }
    });

    // ==========================================
    // START PAGE
    // ==========================================

    try {
        setClassLoadingText("Loading classes...");

        showMessage(
            "Checking administrator access...",
            "info"
        );

        const authorised = await verifyAdmin();

        if (!authorised) {
            setClassLoadingText("Administrator login required");
            return;
        }

        const loaded = await loadClasses();

        if (!loaded) return;

        resetForm();

        showMessage(
            "Manage Subjects is ready. Select a class to begin.",
            "success"
        );

    } catch (error) {
        console.error("Manage Subjects startup error:", error);

        setClassLoadingText("Class loading failed");

        showMessage(
            "Page startup error: " + error.message,
            "error"
        );
    }
});
