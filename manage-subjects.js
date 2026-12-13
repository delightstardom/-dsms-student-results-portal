
// =====================================================
// DSMS RESULTS PORTAL
// MANAGE SUBJECTS
// SINGLE SUBJECT ENTRY + BULK SAVE + FULL EDIT SUPPORT
// SSS DEPARTMENT EDIT CORRECTION
// =====================================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const classId = $("classId");
    const departmentWrap = $("departmentWrap");
    const departmentSelect = $("departmentSelect");
    const subjectName = $("subjectName");
    const subjectUuid = $("subjectUuid");
    const subjectForm = $("subjectForm");
    const addSubjectButton = $("addSubjectButton");
    const saveButton = $("saveButton");
    const cancelButton = $("cancelButton");
    const pendingSubjects = $("pendingSubjects");
    const pendingCount = $("pendingCount");
    const message = $("message");
    const subjectTable = $("subjectTable");
    const filterClass = $("filterClass");
    const searchSubject = $("searchSubject");
    const refreshButton = $("refreshButton");

    const totalSubjects = $("totalSubjects");
    const activeSubjects = $("activeSubjects");
    const inactiveSubjects = $("inactiveSubjects");
    const formHeading = $("formHeading");

    let classes = [];
    let subjects = [];
    let assignments = [];
    let pendingList = [];
    let editingAssignmentId = null;
    let editingSubjectId = null;
    let editingDirectSubject = false;
    let saving = false;

    const normalise = value =>
        String(value || "").trim().toUpperCase().replace(/\s+/g, " ");

    function showMessage(text, type = "success") {
        message.textContent = text;
        message.style.color =
            type === "error" ? "#b91c1c" :
            type === "warning" ? "#b45309" : "#15803d";
    }

    function clearMessage() {
        message.textContent = "";
    }

    function isSSS(name) {
        return normalise(name).startsWith("SSS");
    }

    function selectedClassName() {
        return classes.find(c => c.id === classId.value)?.class_name || "";
    }

    function selectedDepartment() {
        if (!isSSS(selectedClassName())) return null;

        return departmentSelect.value === "ALL"
            ? null
            : departmentSelect.value;
    }

    function updateDepartmentField() {
        const show = isSSS(selectedClassName());

        departmentWrap.classList.toggle("hidden", !show);
        departmentSelect.required = show;

        if (!show) departmentSelect.value = "ALL";
    }

    function resetEditor(keepClass = true) {
        const previousClass = keepClass ? classId.value : "";

        subjectUuid.value = "";
        subjectName.value = "";

        editingAssignmentId = null;
        editingSubjectId = null;
        editingDirectSubject = false;

        formHeading.textContent = "Register Class Subjects";
        saveButton.textContent = "Save All Subjects";

        addSubjectButton.textContent = "+ Add Subject";
        addSubjectButton.classList.remove("hidden");
        addSubjectButton.disabled = false;

        cancelButton.classList.add("hidden");
        saveButton.disabled = false;

        pendingList = [];
        renderPending();

        classId.value = previousClass;
        updateDepartmentField();
        clearMessage();
    }

    function renderPending() {
        pendingSubjects.innerHTML = "";

        pendingCount.textContent =
            pendingList.length +
            (pendingList.length === 1 ? " subject" : " subjects");

        if (!pendingList.length) {
            pendingSubjects.innerHTML =
                '<div class="empty-pending">No subjects added yet.</div>';
            return;
        }

        pendingList.forEach((name, index) => {
            const item = document.createElement("div");
            item.className = "pending-item";

            const label = document.createElement("span");
            label.textContent = name;

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "remove-btn";
            remove.textContent = "Remove";

            remove.addEventListener("click", () => {
                pendingList.splice(index, 1);
                renderPending();
            });

            item.append(label, remove);
            pendingSubjects.appendChild(item);
        });
    }

    function addPendingSubject() {
        clearMessage();

        const className = selectedClassName();
        const name = subjectName.value.trim();

        if (!classId.value || !className) {
            showMessage("Please select a class first.", "error");
            return;
        }

        if (!name) {
            showMessage("Enter a subject name.", "error");
            subjectName.focus();
            return;
        }

        if (isSSS(className)) {
            const department = normalise(departmentSelect.value);

            if (!department) {
                showMessage("Please select an SSS department.", "error");
                return;
            }

            if (
                normalise(name) === "YORUBA" &&
                !["ARTS", "COMMERCIAL"].includes(department)
            ) {
                showMessage(
                    "Yoruba is only available to Arts and Commercial.",
                    "error"
                );
                return;
            }
        }

        if (pendingList.some(x => normalise(x) === normalise(name))) {
            showMessage("This subject is already in the pending list.", "warning");
            return;
        }

        pendingList.push(name);
        subjectName.value = "";

        renderPending();
        subjectName.focus();

        showMessage("Subject added to the pending list.");
    }

    async function loadClasses() {
        classId.innerHTML = '<option value="">Loading classes...</option>';
        filterClass.innerHTML = '<option value="">All Classes</option>';

        const { data, error } = await db
            .from("classes")
            .select("id, class_name, is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) throw error;

        classes = data || [];

        classId.innerHTML = '<option value="">Select Class</option>';

        classes.forEach(cls => {
            const option = document.createElement("option");
            option.value = cls.id;
            option.textContent = cls.class_name;
            classId.appendChild(option);

            const filterOption = document.createElement("option");
            filterOption.value = cls.class_name;
            filterOption.textContent = cls.class_name;
            filterClass.appendChild(filterOption);
        });
    }

    async function loadSubjects() {
        subjectTable.innerHTML =
            '<tr><td colspan="6">Loading subjects...</td></tr>';

        const { data, error } = await db
            .from("subjects")
            .select("id, subject_name, status, class_id, is_active")
            .order("subject_name");

        if (error) throw error;

        subjects = data || [];

        const result = await db
            .from("class_subjects")
            .select("id, class_name, department, subject_id");

        if (result.error) throw result.error;

        assignments = result.data || [];

        renderSubjects();
        updateStats();
    }

    function getClassNameById(id) {
        return classes.find(c => c.id === id)?.class_name || "";
    }

    function getSubjectAssignments(subject) {
        const rows = assignments.filter(a => a.subject_id === subject.id);

        if (rows.length) return rows;

        const className = getClassNameById(subject.class_id);

        if (className) {
            return [{
                id: null,
                class_name: className,
                department: null,
                subject_id: subject.id
            }];
        }

        return [];
    }

    function renderSubjects() {
        subjectTable.innerHTML = "";

        const search = normalise(searchSubject.value);
        const filter = normalise(filterClass.value);

        const rows = [];

        subjects.forEach(subject => {
            getSubjectAssignments(subject).forEach(assignment => {
                if (
                    filter &&
                    normalise(assignment.class_name) !== filter
                ) return;

                if (
                    search &&
                    !normalise(subject.subject_name).includes(search)
                ) return;

                rows.push({ subject, assignment });
            });
        });

        if (!rows.length) {
            subjectTable.innerHTML =
                '<tr><td colspan="6">No matching subjects found.</td></tr>';
            return;
        }

        rows.forEach((row, index) => {
            const { subject, assignment } = row;
            const tr = document.createElement("tr");

            const serial = document.createElement("td");
            serial.textContent = index + 1;

            const name = document.createElement("td");
            name.textContent = subject.subject_name;

            const cls = document.createElement("td");
            cls.textContent = assignment.class_name || "—";

            const department = document.createElement("td");
            department.textContent =
                assignment.department || "All Departments";

            const status = document.createElement("td");

            const active =
                subject.is_active !== false &&
                normalise(subject.status) !== "INACTIVE";

            status.innerHTML = active
                ? '<span class="status active">Active</span>'
                : '<span class="status inactive">Inactive</span>';

            const actions = document.createElement("td");
            const actionBox = document.createElement("div");
            actionBox.className = "action-buttons";

            const edit = document.createElement("button");
            edit.type = "button";
            edit.className = "edit-btn";
            edit.textContent = "Edit";

            edit.addEventListener("click", () => {
                editAssignment(subject, assignment);
            });

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "remove-btn";
            toggle.textContent = active ? "Deactivate" : "Activate";

            toggle.addEventListener("click", () => {
                toggleSubject(subject);
            });

            actionBox.append(edit, toggle);
            actions.appendChild(actionBox);

            tr.append(serial, name, cls, department, status, actions);
            subjectTable.appendChild(tr);
        });
    }

    function updateStats() {
        totalSubjects.textContent = subjects.length;

        const active = subjects.filter(s =>
            s.is_active !== false &&
            normalise(s.status) !== "INACTIVE"
        ).length;

        activeSubjects.textContent = active;
        inactiveSubjects.textContent = subjects.length - active;
    }

    async function findExistingSubject(classID, name) {
        const { data, error } = await db
            .from("subjects")
            .select("id, subject_name, status, is_active, class_id")
            .eq("class_id", classID)
            .ilike("subject_name", name)
            .limit(1);

        if (error) throw error;
        if (data?.length) return data[0];

        const { data: unlinked, error: unlinkedError } = await db
            .from("subjects")
            .select("id, subject_name, status, is_active, class_id")
            .is("class_id", null)
            .ilike("subject_name", name)
            .limit(1);

        if (unlinkedError) throw unlinkedError;

        return unlinked?.[0] || null;
    }

    async function checkAssignment(className, subjectID, department) {
        let query = db
            .from("class_subjects")
            .select("id")
            .eq("class_name", className)
            .eq("subject_id", subjectID);

        query = department === null
            ? query.is("department", null)
            : query.eq("department", department);

        const { data, error } = await query.limit(1);

        if (error) throw error;

        return !!data?.length;
    }

    async function saveOneSubject(name, classID, className, department) {
        const senior = isSSS(className);

        if (
            senior &&
            normalise(name) === "YORUBA" &&
            !["ARTS", "COMMERCIAL"].includes(normalise(department))
        ) {
            throw new Error("Yoruba is only available to Arts and Commercial.");
        }

        let subject = await findExistingSubject(classID, name);

        if (!subject) {
            const { data, error } = await db
                .from("subjects")
                .insert({
                    subject_name: name,
                    class_id: classID,
                    status: "active",
                    is_active: true
                })
                .select()
                .single();

            if (error) throw error;
            subject = data;
        }

        if (!senior) {
            if (subject.class_id === null) {
                const { error } = await db
                    .from("subjects")
                    .update({ class_id: classID })
                    .eq("id", subject.id);

                if (error) throw error;
            }

            return "saved";
        }

        if (await checkAssignment(className, subject.id, department)) {
            return "duplicate";
        }

        if (department === null) {
            const { data, error } = await db
                .from("class_subjects")
                .select("id")
                .eq("class_name", className)
                .eq("subject_id", subject.id)
                .limit(1);

            if (error) throw error;

            if (data?.length) {
                throw new Error("This subject already has a department assignment.");
            }
        } else if (await checkAssignment(className, subject.id, null)) {
            throw new Error("This subject is already assigned to All Departments.");
        }

        const { error } = await db
            .from("class_subjects")
            .insert({
                class_name: className,
                department,
                subject_id: subject.id
            });

        if (error) throw error;

        return "saved";
    }

    async function savePendingSubjects() {
        if (saving) return;

        const classID = classId.value;
        const className = selectedClassName();
        const department = selectedDepartment();

        if (!classID || !className) {
            showMessage("Please select a class.", "error");
            return;
        }

        if (!pendingList.length) {
            showMessage("Please add at least one subject.", "error");
            return;
        }

        saving = true;
        saveButton.disabled = true;
        addSubjectButton.disabled = true;
        saveButton.textContent = "Saving...";

        const originalClass = classID;
        const originalDepartment = departmentSelect.value;
        const names = [...pendingList];

        let saved = 0;
        let duplicates = 0;
        const failed = [];

        for (const name of names) {
            try {
                const result = await saveOneSubject(
                    name, classID, className, department
                );

                if (result === "duplicate") duplicates++;
                else saved++;
            } catch (error) {
                failed.push({ name, error: error.message });
            }
        }

        pendingList = failed.map(item => item.name);

        try {
            await loadSubjects();
        } catch (error) {
            showMessage("Subjects saved, but list refresh failed: " + error.message, "warning");
        }

        classId.value = originalClass;
        departmentSelect.value = originalDepartment;
        updateDepartmentField();
        renderPending();

        saving = false;
        saveButton.disabled = false;
        addSubjectButton.disabled = false;
        saveButton.textContent = "Save All Subjects";

        if (failed.length) {
            showMessage(
                saved + " saved; " + duplicates +
                " already assigned. Failed: " +
                failed.map(x => x.name + " (" + x.error + ")").join("; "),
                "warning"
            );
        } else {
            showMessage(
                saved + " subject(s) saved successfully. " +
                duplicates + " duplicate(s) skipped. Your class remains selected."
            );
        }
    }

    function editAssignment(subject, assignment) {
        resetEditor(true);

        const matchingClass = classes.find(
            c => normalise(c.class_name) === normalise(assignment.class_name)
        );

        if (!matchingClass) {
            showMessage("The class for this subject could not be found.", "error");
            return;
        }

        classId.value = matchingClass.id;
        updateDepartmentField();

        if (isSSS(assignment.class_name)) {
            departmentSelect.value = assignment.department || "ALL";
        }

        subjectUuid.value = subject.id;
        editingSubjectId = subject.id;
        editingAssignmentId = assignment.id;
        editingDirectSubject = !assignment.id;

        subjectName.value = subject.subject_name;

        formHeading.textContent = "Edit Subject";
        saveButton.textContent = "Update Subject";

        addSubjectButton.classList.add("hidden");
        cancelButton.classList.remove("hidden");

        window.scrollTo({ top: 0, behavior: "smooth" });
        subjectName.focus();
    }

    // Check whether the requested department would duplicate
    // an existing assignment for the same SSS class and subject.
    async function checkEditDepartmentConflict(
        className,
        subjectID,
        desiredDepartment,
        currentAssignmentID
    ) {
        const { data, error } = await db
            .from("class_subjects")
            .select("id, department")
            .eq("class_name", className)
            .eq("subject_id", subjectID);

        if (error) throw error;

        const otherAssignments = (data || []).filter(row =>
            row.id !== currentAssignmentID
        );

        return otherAssignments.some(row => {
            // All Departments conflicts with every specific department.
            if (desiredDepartment === null) return true;

            // An existing All Departments assignment conflicts
            // with any specific department.
            if (row.department === null) return true;

            // Same department is a duplicate.
            return normalise(row.department) === normalise(desiredDepartment);
        });
    }

    async function updateExistingSubject() {
        const id = editingSubjectId;
        const name = subjectName.value.trim();
        const className = selectedClassName();
        const department = selectedDepartment();

        if (!id || !name || !classId.value) {
            showMessage("Please enter a subject name.", "error");
            return;
        }

        if (
            isSSS(className) &&
            normalise(name) === "YORUBA" &&
            !["ARTS", "COMMERCIAL"].includes(normalise(department))
        ) {
            showMessage(
                "Yoruba is only available to Arts and Commercial.",
                "error"
            );
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Updating...";

        try {
            if (isSSS(className)) {
                const conflict = await checkEditDepartmentConflict(
                    className,
                    id,
                    department,
                    editingAssignmentId
                );

                if (conflict) {
                    throw new Error(
                        "This subject is already assigned to that department, or to All Departments."
                    );
                }
            }

            // Update the subject name.
            const { error: nameError } = await db
                .from("subjects")
                .update({ subject_name: name })
                .eq("id", id);

            if (nameError) throw nameError;

            if (isSSS(className)) {

                if (editingAssignmentId) {
                    // Existing SSS assignment: update its department.
                    const { error: assignmentError } = await db
                        .from("class_subjects")
                        .update({
                            department: department
                        })
                        .eq("id", editingAssignmentId);

                    if (assignmentError) throw assignmentError;

                } else {
                    // Direct subjects.class_id record with no
                    // class_subjects assignment: create the assignment.
                    const { error: insertError } = await db
                        .from("class_subjects")
                        .insert({
                            class_name: className,
                            department: department,
                            subject_id: id
                        });

                    if (insertError) throw insertError;
                }
            }

            await loadSubjects();

            resetEditor(true);

            showMessage(
                isSSS(className)
                    ? "Subject and SSS department updated successfully."
                    : "Subject updated successfully."
            );

        } catch (error) {
            showMessage("Update failed: " + error.message, "error");

        } finally {
            saveButton.disabled = false;

            saveButton.textContent = editingSubjectId
                ? "Update Subject"
                : "Save All Subjects";
        }
    }

    async function toggleSubject(subject) {
        const currentlyActive =
            subject.is_active !== false &&
            normalise(subject.status) !== "INACTIVE";

        const newActive = !currentlyActive;

        const { error } = await db
            .from("subjects")
            .update({
                is_active: newActive,
                status: newActive ? "active" : "inactive"
            })
            .eq("id", subject.id);

        if (error) {
            showMessage("Could not update subject: " + error.message, "error");
            return;
        }

        await loadSubjects();

        showMessage(
            subject.subject_name +
            (newActive ? " activated." : " deactivated.")
        );
    }

    // EVENTS

    classId.addEventListener("change", function () {
        if (pendingList.length) {
            showMessage(
                "Save or remove your pending subjects before changing class.",
                "warning"
            );
            return;
        }

        resetEditor(true);
        updateDepartmentField();
    });

    departmentSelect.addEventListener("change", function () {
        if (pendingList.length) {
            showMessage(
                "Save or remove pending subjects before changing department.",
                "warning"
            );
            return;
        }

        clearMessage();
    });

    addSubjectButton.addEventListener("click", addPendingSubject);

    subjectName.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !editingSubjectId) {
            event.preventDefault();
            addPendingSubject();
        }
    });

    subjectForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        if (editingSubjectId) {
            await updateExistingSubject();
        } else {
            await savePendingSubjects();
        }
    });

    cancelButton.addEventListener("click", function () {
        resetEditor(true);
        showMessage("Editing cancelled.");
    });

    refreshButton.addEventListener("click", async function () {
        try {
            await loadSubjects();
            showMessage("Subject list refreshed.");
        } catch (error) {
            showMessage(error.message, "error");
        }
    });

    filterClass.addEventListener("change", renderSubjects);
    searchSubject.addEventListener("input", renderSubjects);

    // INITIAL LOAD

    if (!db) {
        showMessage("Supabase client was not found. Check supabase.js.", "error");
        return;
    }

    try {
        await loadClasses();
        await loadSubjects();
        renderPending();
        updateDepartmentField();
    } catch (error) {
        showMessage("Page loading error: " + error.message, "error");
    }

});
