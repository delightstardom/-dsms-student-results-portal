
// =====================================================
// DELIGHT STARDOM MODEL SCHOOL
// ALL STUDENTS MANAGEMENT
// EDIT STUDENT + SSS DEPARTMENT MANAGEMENT
// BCRYPT PIN UPDATE
// UNLIMITED UPPERCASE LETTER PIN
// ACTIVATE / DEACTIVATE + SAFE DELETE
// =====================================================

document.addEventListener("DOMContentLoaded", async function () {

    "use strict";

    const db = window.dsmsSupabase;
    const $ = id => document.getElementById(id);

    const table = $("studentsTable");
    const message = $("message");
    const editForm = $("editForm");
    const updateButton = $("updateButton");

    const editClassName = $("editClassName");
    const editDepartmentWrap = $("editDepartmentWrap");
    const editDepartment = $("editDepartment");

    let students = [];
    let saving = false;

    // =================================================
    // MESSAGE
    // =================================================

    function showMessage(text, type = "info") {

        if (!message) return;

        message.textContent = text;
        message.className = "message " + type;

        message.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function clearMessage() {

        if (!message) return;

        message.textContent = "";
        message.className = "message";
    }

    // =================================================
    // SAFE HTML
    // =================================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function statusBadge(status) {

        const css = status === "active" ? "active" : "inactive";

        return `<span class="status ${css}">${escapeHTML(status || "unknown")}</span>`;
    }

    // =================================================
    // IDENTIFY SSS CLASSES
    // =================================================

    function isSSSClass(className) {

        const value = String(className || "")
            .trim()
            .toUpperCase()
            .replace(/[_-]+/g, " ")
            .replace(/\s+/g, " ");

        return [
            "SSS ONE",
            "SSS TWO",
            "SSS THREE",
            "SSS 1",
            "SSS 2",
            "SSS 3",
            "SSS1",
            "SSS2",
            "SSS3"
        ].includes(value);
    }

    // =================================================
    // DEPARTMENT FIELD
    // =================================================

    function updateDepartmentField(clearForNonSSS = true) {

        if (!editDepartmentWrap || !editDepartment) return;

        if (isSSSClass(editClassName.value)) {

            editDepartmentWrap.classList.remove("hidden");
            editDepartment.required = true;

        } else {

            editDepartmentWrap.classList.add("hidden");
            editDepartment.required = false;

            if (clearForNonSSS) {
                editDepartment.value = "";
            }
        }
    }

    editClassName.addEventListener("input", function () {
        updateDepartmentField(true);
    });

    editClassName.addEventListener("change", function () {
        updateDepartmentField(true);
    });

    // =================================================
    // CHECK SUPABASE AND REQUIRED ELEMENTS
    // =================================================

    if (!db) {

        showMessage(
            "Supabase connection was not found. Check supabase.js.",
            "error"
        );

        return;
    }

    if (!table || !editForm || !updateButton) {

        showMessage(
            "A required page element is missing. Please check all-students.html.",
            "error"
        );

        return;
    }

    // =================================================
    // UNLIMITED UPPERCASE LETTER PIN INPUT
    // =================================================

    $("editPin").addEventListener("input", function () {

        this.value = this.value.toUpperCase().replace(/[^A-Z]/g, "");

    });

    $("editConfirmPin").addEventListener("input", function () {

        this.value = this.value.toUpperCase().replace(/[^A-Z]/g, "");

    });

    // =================================================
    // VERIFY ADMINISTRATOR
    // =================================================

    try {

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData?.session?.user;

        if (!user) {

            location.href = "adml.html";
            return;
        }

        const { data: admin, error: adminError } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (adminError) throw adminError;

        if (!admin) {

            await db.auth.signOut();

            location.href = "adml.html";
            return;
        }

    } catch (error) {

        console.error("DSMS administrator verification:", error);

        showMessage(
            "Administrator verification failed: " + error.message,
            "error"
        );

        return;
    }

    // =================================================
    // LOAD STUDENTS
    // =================================================

    async function loadStudents() {

        table.innerHTML =
            '<tr><td colspan="8">Loading students...</td></tr>';

        try {

            const { data, error } = await db
                .from("students")
                .select(`
                    id,
                    student_id,
                    full_name,
                    class_name,
                    department,
                    sex,
                    status,
                    deleted_at,
                    created_at
                `)
                .is("deleted_at", null)
                .order("full_name");

            if (error) throw error;

            students = data || [];

            populateClasses();
            displayStudents();

            await updateStatistics();

            clearMessage();

        } catch (error) {

            console.error("DSMS load students:", error);

            table.innerHTML =
                '<tr><td colspan="8">Unable to load students.</td></tr>';

            showMessage(
                "Loading students failed: " + error.message,
                "error"
            );
        }
    }

    // =================================================
    // STATISTICS
    // =================================================

    async function updateStatistics() {

        $("activeCount").textContent =
            students.filter(student => student.status === "active").length;

        $("inactiveCount").textContent =
            students.filter(student => student.status === "inactive").length;

        $("totalCount").textContent = students.length;

        try {

            const { count, error } = await db
                .from("students")
                .select("id", {
                    count: "exact",
                    head: true
                })
                .not("deleted_at", "is", null);

            if (error) throw error;

            $("deletedCount").textContent = count ?? 0;

        } catch (error) {

            console.error("DSMS deleted student count:", error);

            $("deletedCount").textContent = "—";
        }
    }

    // =================================================
    // CLASS FILTER
    // =================================================

    function populateClasses() {

        const select = $("classFilter");
        const previous = select.value;

        const classes = [
            ...new Set(
                students
                    .map(student => student.class_name)
                    .filter(Boolean)
            )
        ].sort();

        select.innerHTML = '<option value="">All Classes</option>';

        classes.forEach(className => {

            const option = document.createElement("option");

            option.value = className;
            option.textContent = className;

            select.appendChild(option);
        });

        select.value = previous;
    }

    // =================================================
    // DISPLAY STUDENTS
    // =================================================

    function displayStudents() {

        const search = $("searchInput").value
            .toLowerCase()
            .trim();

        const selectedClass = $("classFilter").value;

        const filtered = students.filter(student => {

            const matchesSearch =
                String(student.student_id || "")
                    .toLowerCase()
                    .includes(search) ||
                String(student.full_name || "")
                    .toLowerCase()
                    .includes(search);

            const matchesClass =
                !selectedClass ||
                student.class_name === selectedClass;

            return matchesSearch && matchesClass;
        });

        if (!filtered.length) {

            table.innerHTML =
                '<tr><td colspan="8">No matching students found.</td></tr>';

            return;
        }

        table.innerHTML = filtered.map((student, index) => `

            <tr>

                <td>${index + 1}</td>

                <td>${escapeHTML(student.student_id)}</td>

                <td>${escapeHTML(student.full_name)}</td>

                <td>${escapeHTML(student.class_name)}</td>

                <td>${escapeHTML(student.department || "-")}</td>

                <td>${escapeHTML(student.sex || "-")}</td>

                <td>${statusBadge(student.status)}</td>

                <td>

                    <div class="actions">

                        <button type="button"
                            class="gold"
                            data-action="edit"
                            data-id="${escapeHTML(student.id)}">
                            Edit
                        </button>

                        <button type="button"
                            class="${student.status === "active" ? "grey" : "green"}"
                            data-action="toggle"
                            data-id="${escapeHTML(student.id)}">
                            ${student.status === "active" ? "Deactivate" : "Activate"}
                        </button>

                        <button type="button"
                            class="red"
                            data-action="delete"
                            data-id="${escapeHTML(student.id)}">
                            Delete
                        </button>

                    </div>

                </td>

            </tr>

        `).join("");
    }

    // =================================================
    // OPEN EDIT FORM
    // =================================================

    function openEdit(id) {

        const student = students.find(item => item.id === id);

        if (!student) {

            showMessage(
                "Student record could not be found.",
                "error"
            );

            return;
        }

        clearMessage();

        $("editUuid").value = student.id;

        $("editStudentId").value = student.student_id || "";

        $("editFullName").value = student.full_name || "";

        $("editClassName").value = student.class_name || "";

        $("editSex").value = student.sex || "Male";

        $("editStatus").value = student.status || "active";

        $("editPin").value = "";

        $("editConfirmPin").value = "";

        editDepartment.value = student.department || "";

        updateDepartmentField(false);

        $("editPanel").classList.remove("hidden");

        $("editPanel").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // =================================================
    // SAVE STUDENT DETAILS
    // =================================================

    async function saveStudent() {

        if (saving) return;

        console.log("DSMS: Save Changes button clicked.");

        const id = $("editUuid").value.trim();

        const studentId = $("editStudentId").value.trim();

        const fullName = $("editFullName").value.trim();

        const className = $("editClassName").value.trim();

        const sex = $("editSex").value;

        const status = $("editStatus").value;

        const sssStudent = isSSSClass(className);

        const department = sssStudent
            ? editDepartment.value
            : null;

        const pin = $("editPin").value.trim().toUpperCase();

        const confirmPin = $("editConfirmPin").value.trim().toUpperCase();

        // ---------------------------------------------
        // VALIDATION
        // ---------------------------------------------

        if (!id) {

            showMessage(
                "Student record ID is missing. Click Edit again.",
                "error"
            );

            return;
        }

        if (!studentId || !fullName || !className) {

            showMessage(
                "Please complete Student ID, Full Name and Class.",
                "error"
            );

            return;
        }

        if (sssStudent && ![
            "Science",
            "Arts",
            "Commercial"
        ].includes(department)) {

            showMessage(
                "Please select Science, Arts or Commercial for this SSS student.",
                "error"
            );

            editDepartment.focus();
            return;
        }

        if (!["Male", "Female"].includes(sex)) {

            showMessage(
                "Please select Male or Female.",
                "error"
            );

            return;
        }

        if (!["active", "inactive"].includes(status)) {

            showMessage(
                "Please select a valid student status.",
                "error"
            );

            return;
        }

        // ---------------------------------------------
        // PIN VALIDATION
        // ---------------------------------------------

        if (pin || confirmPin) {

            if (!/^[A-Z]+$/.test(pin)) {

                showMessage(
                    "New PIN must contain uppercase letters A-Z only. There is no length limit.",
                    "error"
                );

                return;
            }

            if (!/^[A-Z]+$/.test(confirmPin)) {

                showMessage(
                    "Confirmation PIN must contain uppercase letters A-Z only.",
                    "error"
                );

                return;
            }

            if (pin !== confirmPin) {

                showMessage(
                    "The two PIN entries do not match.",
                    "error"
                );

                return;
            }
        }

        // ---------------------------------------------
        // PREPARE UPDATE
        // ---------------------------------------------

        const updateData = {

            student_id: studentId,

            full_name: fullName,

            class_name: className,

            department: department,

            sex: sex,

            status: status

        };

        saving = true;

        updateButton.disabled = true;

        updateButton.textContent = "Saving...";

        showMessage(
            "Saving student details. Please wait...",
            "info"
        );

        try {

            // -----------------------------------------
            // UPDATE STUDENT RECORD
            // -----------------------------------------

            const { data, error } = await db
                .from("students")
                .update(updateData)
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {

                throw new Error(
                    "No student record was updated. Check administrator permissions."
                );
            }

            // -----------------------------------------
            // UPDATE PIN IF ENTERED
            // -----------------------------------------

            if (pin) {

                const { data: pinResult, error: pinError } =
                    await db.rpc("dsms_update_student_pin", {

                        p_student_uuid: id,

                        p_pin: pin

                    });

                if (pinError) {

                    throw new Error(
                        "Student details were saved, but PIN update failed: " +
                        pinError.message
                    );
                }

                if (!pinResult || pinResult.success !== true) {

                    throw new Error(
                        "Student details were saved, but the PIN update was not confirmed."
                    );
                }
            }

            // -----------------------------------------
            // SUCCESS
            // -----------------------------------------

            $("editPanel").classList.add("hidden");

            $("editPin").value = "";

            $("editConfirmPin").value = "";

            await loadStudents();

            showMessage(

                pin
                    ? "Student details and PIN updated successfully."
                    : "Student details updated successfully.",

                "success"
            );

        } catch (error) {

            console.error("DSMS student update error:", error);

            showMessage(
                "Unable to save student details: " +
                (error.message || "Unknown error."),
                "error"
            );

        } finally {

            saving = false;

            updateButton.disabled = false;

            updateButton.textContent = "Save Changes";
        }
    }

    // =================================================
    // SAVE BUTTON
    // =================================================

    updateButton.addEventListener("click", saveStudent);

    editForm.addEventListener("submit", function(event) {

        event.preventDefault();

        saveStudent();

    });

    // =================================================
    // CANCEL EDIT
    // =================================================

    $("cancelEdit").addEventListener("click", function() {

        $("editPanel").classList.add("hidden");

        $("editPin").value = "";

        $("editConfirmPin").value = "";

        clearMessage();
    });

    // =================================================
    // ACTIVATE / DEACTIVATE
    // =================================================

    async function toggleStatus(id) {

        const student = students.find(item => item.id === id);

        if (!student) return;

        const newStatus =
            student.status === "active" ? "inactive" : "active";

        if (!confirm(
            `Change ${student.full_name}'s status to ${newStatus}?`
        )) return;

        try {

            const { data, error } = await db
                .from("students")
                .update({ status: newStatus })
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {

                throw new Error("Student status was not changed.");
            }

            await loadStudents();

            showMessage(
                "Student status updated successfully.",
                "success"
            );

        } catch (error) {

            console.error("DSMS status update:", error);

            showMessage(
                "Status update failed: " + error.message,
                "error"
            );
        }
    }

    // =================================================
    // SAFE SOFT DELETE
    // =================================================

    async function deleteStudent(id) {

        const student = students.find(item => item.id === id);

        if (!student) return;

        const confirmation = prompt(
            `Move ${student.full_name} to the Recycle Bin?\n\nTheir results will be preserved.\n\nType DELETE to confirm.`
        );

        if (confirmation !== "DELETE") return;

        try {

            const { data, error } = await db
                .from("students")
                .update({
                    deleted_at: new Date().toISOString()
                })
                .eq("id", id)
                .is("deleted_at", null)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {

                throw new Error(
                    "Student could not be moved to the Recycle Bin."
                );
            }

            await loadStudents();

            showMessage(
                "Student moved to Recycle Bin. Existing results are preserved.",
                "success"
            );

        } catch (error) {

            console.error("DSMS student delete:", error);

            showMessage(
                "Delete failed: " + error.message,
                "error"
            );
        }
    }

    // =================================================
    // TABLE ACTIONS
    // =================================================

    table.addEventListener("click", async function(event) {

        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = button.dataset.id;

        const action = button.dataset.action;

        if (action === "edit") {

            openEdit(id);

            return;
        }

        button.disabled = true;

        try {

            if (action === "toggle") {

                await toggleStatus(id);
            }

            if (action === "delete") {

                await deleteStudent(id);
            }

        } finally {

            button.disabled = false;
        }
    });

    // =================================================
    // SEARCH, FILTER AND REFRESH
    // =================================================

    $("searchInput").addEventListener("input", displayStudents);

    $("classFilter").addEventListener("change", displayStudents);

    $("refreshButton").addEventListener("click", loadStudents);

    // =================================================
    // START PAGE
    // =================================================

    console.log("DSMS All Students Management loaded.");

    await loadStudents();

});
