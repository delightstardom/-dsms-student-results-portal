
document.addEventListener("DOMContentLoaded", async function () {
    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const subjectForm = $("subjectForm");
    const subjectTable = $("subjectTable");
    const message = $("message");
    const saveButton = $("saveButton");
    const classId = $("classId");
    const filterClass = $("filterClass");
    const subjectUuid = $("subjectUuid");
    const subjectName = $("subjectName");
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
    let editingDepartment = null;

    function normalise(value) {
        return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
    }

    function isSSS(name) {
        return normalise(name).startsWith("sss");
    }

    function showMessage(text, type = "info") {
        message.textContent = text;
        message.className = "message " + type;
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "message";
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

    async function verifyAdmin() {
        const { data, error } = await db.auth.getUser();

        if (error || !data.user) {
            showMessage("Please log in as administrator.", "error");
            return false;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();

        if (adminError || !admin) {
            showMessage("Administrator access could not be verified.", "error");
            return false;
        }

        return true;
    }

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
        const { data, error } = await db
            .from("classes")
            .select("id, class_name, is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) {
            showMessage("Class loading error: " + error.message, "error");
            return false;
        }

        classes = data || [];
        fillClassSelect(classId, "Select Class");
        fillClassSelect(filterClass, "Select Class");

        return true;
    }

    function updateDepartmentField() {
        const selected = classes.find(item => item.id === classId.value);
        const show = selected && isSSS(selected.class_name);

        departmentWrap.classList.toggle("hidden", !show);
        departmentSelect.required = !!show;

        if (!show) departmentSelect.value = "";
    }

    function resetForm() {
        subjectForm.reset();
        subjectUuid.value = "";
        editingAssignmentId = null;
        editingDepartment = null;
        formHeading.textContent = "Add New Subject";
        saveButton.textContent = "Save Subject";
        cancelButton.classList.add("hidden");
        updateDepartmentField();
    }

    function departmentLabel(value) {
        return value ? value : "All Departments";
    }

    function updateStats(rows) {
        totalSubjects.textContent = rows.length;
        activeSubjects.textContent = rows.filter(row =>
            row.is_active !== false &&
            normalise(row.status) !== "inactive"
        ).length;
        inactiveSubjects.textContent =
            rows.length - Number(activeSubjects.textContent);
    }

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

        const selectedClass = classes.find(item => item.id === selectedClassId);

        if (!selectedClass) return;

        let rows = [];

        if (isSSS(selectedClass.class_name)) {
            const { data: assignments, error: assignmentError } = await db
                .from("class_subjects")
                .select("id, class_name, department, subject_id")
                .eq("class_name", selectedClass.class_name);

            if (assignmentError) {
                showMessage(
                    "Could not load SSS subject assignments: " + assignmentError.message,
                    "error"
                );
                return;
            }

            const ids = [...new Set((assignments || []).map(a => a.subject_id))];

            if (ids.length) {
                const { data: subjects, error: subjectError } = await db
                    .from("subjects")
                    .select("id, subject_name, class_id, is_active, status, created_at")
                    .eq("class_id", selectedClassId)
                    .in("id", ids)
                    .order("subject_name");

                if (subjectError) {
                    showMessage("Subject loading error: " + subjectError.message, "error");
                    return;
                }

                const subjectMap = new Map((subjects || []).map(s => [s.id, s]));

                rows = (assignments || [])
                    .map(assignment => {
                        const subject = subjectMap.get(assignment.subject_id);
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
                .select("id, subject_name, class_id, is_active, status, created_at")
                .eq("class_id", selectedClassId)
                .order("subject_name");

            if (error) {
                showMessage("Subject loading error: " + error.message, "error");
                return;
            }

            rows = (subjects || []).map(subject => ({
                ...subject,
                assignment_id: null,
                department: null
            }));
        }

        displayedSubjects = rows;
        updateStats(rows);
        renderSubjects();
    }

    function renderSubjects() {
        const search = normalise(searchSubject.value);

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

            const department = departmentLabel(row.department);

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(row.subject_name)}</td>
                    <td>${escapeHTML(
                        classes.find(c => c.id === row.class_id)?.class_name || ""
                    )}</td>
                    <td>${escapeHTML(department)}</td>
                    <td>${isActive ? "Active" : "Inactive"}</td>
                    <td>
                        <div class="actions">
                            <button type="button" class="gold"
                                data-action="edit" data-id="${row.id}"
                                data-assignment="${row.assignment_id || ""}">
                                Edit
                            </button>
                            <button type="button"
                                class="${isActive ? "red" : "green"}"
                                data-action="toggle" data-id="${row.id}">
                                ${isActive ? "Deactivate" : "Activate"}
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    async function saveSubject(event) {
        event.preventDefault();
        clearMessage();

        const selectedClassId = classId.value;
        const selectedClass = classes.find(item => item.id === selectedClassId);
        const name = subjectName.value.trim();

        if (!selectedClass || !name) {
            showMessage("Select a class and enter the subject name.", "error");
            return;
        }

        const sss = isSSS(selectedClass.class_name);
        const department = sss
            ? (departmentSelect.value === "ALL" ? null : departmentSelect.value)
            : null;

        if (sss && !departmentSelect.value) {
            showMessage("Select a department or All Departments.", "error");
            return;
        }

        if (sss && !["Science", "Arts", "Commercial"].includes(department) && department !== null) {
            showMessage("Invalid department selected.", "error");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            // Check duplicate subject name in this class.
            let duplicateQuery = db
                .from("subjects")
                .select("id, subject_name")
                .eq("class_id", selectedClassId)
                .ilike("subject_name", name);

            if (subjectUuid.value) {
                duplicateQuery = duplicateQuery.neq("id", subjectUuid.value);
            }

            const { data: duplicates, error: duplicateError } =
                await duplicateQuery;

            if (duplicateError) throw duplicateError;

            if (duplicates && duplicates.length) {
                showMessage(
                    "This subject name already exists for the selected class. Edit its existing assignment instead.",
                    "error"
                );
                return;
            }

            if (subjectUuid.value) {
                const { error: updateError } = await db
                    .from("subjects")
                    .update({
                        subject_name: name
                    })
                    .eq("id", subjectUuid.value);

                if (updateError) throw updateError;

                if (sss) {
                    if (!editingAssignmentId) {
                        throw new Error(
                            "The SSS assignment record could not be identified. Refresh the list and edit the subject again."
                        );
                    }

                    const { error: assignmentError } = await db
                        .from("class_subjects")
                        .update({ department: department })
                        .eq("id", editingAssignmentId);

                    if (assignmentError) throw assignmentError;
                }

                showMessage("Subject updated successfully.", "success");

            } else {
                const { data: newSubject, error: insertError } = await db
                    .from("subjects")
                    .insert({
                        subject_name: name,
                        class_id: selectedClassId,
                        is_active: true,
                        status: "active"
                    })
                    .select("id")
                    .single();

                if (insertError) throw insertError;

                if (sss) {
                    const { error: assignmentError } = await db
                        .from("class_subjects")
                        .insert({
                            class_name: selectedClass.class_name,
                            department: department,
                            subject_id: newSubject.id
                        });

                    if (assignmentError) {
                        throw new Error(
                            "The subject was created, but its department assignment failed: " +
                            assignmentError.message +
                            ". Please refresh before trying again."
                        );
                    }
                }

                showMessage("Subject added successfully.", "success");
            }

            const savedClassId = selectedClassId;
            resetForm();
            filterClass.value = savedClassId;
            await loadSubjects();

        } catch (error) {
            console.error("Save subject error:", error);
            showMessage("Could not save subject: " + error.message, "error");
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = subjectUuid.value
                ? "Update Subject"
                : "Save Subject";
        }
    }

    function editSubject(id, assignmentId) {
        const row = displayedSubjects.find(item =>
            item.id === id &&
            String(item.assignment_id || "") === String(assignmentId || "")
        );

        if (!row) {
            showMessage("Subject record not found. Refresh and try again.", "error");
            return;
        }

        subjectUuid.value = row.id;
        subjectName.value = row.subject_name;
        classId.value = row.class_id;

        editingAssignmentId = row.assignment_id;
        editingDepartment = row.department;

        updateDepartmentField();

        const selectedClass = classes.find(item => item.id === row.class_id);

        if (selectedClass && isSSS(selectedClass.class_name)) {
            departmentSelect.value = row.department || "ALL";
        }

        formHeading.textContent = "Edit Subject";
        saveButton.textContent = "Update Subject";
        cancelButton.classList.remove("hidden");

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function toggleSubject(id) {
        const row = displayedSubjects.find(item => item.id === id);
        if (!row) return;

        const isActive =
            row.is_active !== false &&
            normalise(row.status) !== "inactive";

        const newStatus = isActive ? "inactive" : "active";

        if (!confirm(
            `${isActive ? "Deactivate" : "Activate"} ${row.subject_name}?`
        )) return;

        const { error } = await db
            .from("subjects")
            .update({
                is_active: !isActive,
                status: newStatus
            })
            .eq("id", id);

        if (error) {
            showMessage("Could not update subject status: " + error.message, "error");
            return;
        }

        showMessage(
            `${row.subject_name} has been ${newStatus}.`,
            "success"
        );

        await loadSubjects();
    }

    subjectForm.addEventListener("submit", saveSubject);

    classId.addEventListener("change", updateDepartmentField);

    filterClass.addEventListener("change", async function () {
        resetForm();
        await loadSubjects();
    });

    searchSubject.addEventListener("input", renderSubjects);

    cancelButton.addEventListener("click", function () {
        resetForm();
        clearMessage();
    });

    refreshButton.addEventListener("click", loadSubjects);

    subjectTable.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === "edit") {
            editSubject(id, button.dataset.assignment);
        } else if (action === "toggle") {
            await toggleSubject(id);
        }
    });

    if (!db) {
        showMessage("Supabase connection not found. Check supabase.js.", "error");
        return;
    }

    if (!await verifyAdmin()) return;

    const loaded = await loadClasses();

    if (loaded) {
        resetForm();
        showMessage(
            "Manage Subjects is ready. Select a class to begin.",
            "success"
        );
    }
});
