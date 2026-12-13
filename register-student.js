
// ==============================================
// DSMS RESULTS PORTAL
// STUDENT REGISTRATION MODULE
// SSS DEPARTMENT SUPPORT
// UPPERCASE LETTER PASSWORD VERSION
// ==============================================

document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const $ = id => document.getElementById(id);

    const registrationSection = $("registrationSection");
    const accessMessage = $("accessMessage");
    const studentForm = $("studentForm");
    const saveButton = $("saveButton");
    const formMessage = $("formMessage");

    const pinInput = $("pin");
    const confirmPinInput = $("confirmPin");

    const classInput = $("className");
    const departmentWrap = $("departmentWrap");
    const departmentSelect = $("departmentSelect");

    let registrationInProgress = false;

    function showMessage(message, type) {
        formMessage.textContent = message;
        formMessage.className = "message " + type;
    }

    function isSSSClass(className) {
        const value = className.trim().toUpperCase()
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

    // ==========================================
    // SHOW OR HIDE DEPARTMENT FIELD
    // ==========================================

    function updateDepartmentField() {

        if (!classInput || !departmentWrap || !departmentSelect) {
            return;
        }

        const isSSS = isSSSClass(classInput.value);

        if (isSSS) {

            departmentWrap.classList.remove("hidden");
            departmentSelect.required = true;

        } else {

            departmentWrap.classList.add("hidden");
            departmentSelect.required = false;
            departmentSelect.value = "";

        }
    }

    if (classInput) {

        classInput.addEventListener("input", updateDepartmentField);
        classInput.addEventListener("change", updateDepartmentField);

    }

    // ==========================================
    // DATABASE CONNECTION
    // ==========================================

    if (!db) {

        accessMessage.textContent =
            "Database connection failed. Check supabase.js.";

        return;
    }

    // ==========================================
    // PASSWORD: UPPERCASE LETTERS ONLY
    // ==========================================

    [pinInput, confirmPinInput].forEach(function (input) {

        input.setAttribute("type", "text");
        input.setAttribute("autocomplete", "off");
        input.setAttribute("pattern", "[A-Z]+");
        input.setAttribute("title", "Use uppercase letters only.");

        input.addEventListener("input", function () {

            input.value = input.value
                .toUpperCase()
                .replace(/[^A-Z]/g, "");

        });

    });

    // ==========================================
    // VERIFY ADMINISTRATOR
    // ==========================================

    try {

        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        const user = data.session?.user;

        if (!user) {

            window.location.href = "adml.html";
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

            alert("Administrator access denied.");

            window.location.href = "adml.html";
            return;

        }

        accessMessage.classList.add("hidden");
        registrationSection.classList.remove("hidden");

    } catch (error) {

        console.error("Administrator verification error:", error);

        accessMessage.textContent =
            "Access error: " + error.message;

        return;

    }

    // ==========================================
    // REGISTER STUDENT
    // ==========================================

    studentForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        if (registrationInProgress) return;

        const studentId = $("studentId").value.trim();

        const fullName = $("fullName").value.trim();

        const className = classInput.value.trim();

        const sex = $("sex").value;

        const pin = pinInput.value;

        const confirmPin = confirmPinInput.value;

        const status = $("status").value;

        const sssStudent = isSSSClass(className);

        const department = sssStudent
            ? departmentSelect.value
            : null;

        formMessage.className = "message";
        formMessage.textContent = "";

        // REQUIRED FIELDS

        if (!studentId || !fullName || !className) {

            showMessage(
                "Complete all required student information.",
                "error"
            );

            return;

        }

        // DEPARTMENT VALIDATION

        if (sssStudent && ![
            "Science",
            "Arts",
            "Commercial"
        ].includes(department)) {

            showMessage(
                "Select Science, Arts or Commercial for this SSS student.",
                "error"
            );

            departmentSelect.focus();
            return;

        }

        // PASSWORD VALIDATION

        if (!/^[A-Z]+$/.test(pin)) {

            showMessage(
                "Password must contain uppercase letters only.",
                "error"
            );

            return;

        }

        if (pin !== confirmPin) {

            showMessage(
                "Password entries do not match.",
                "error"
            );

            return;

        }

        // SEX VALIDATION

        if (!["Male", "Female"].includes(sex)) {

            showMessage(
                "Select the student's sex.",
                "error"
            );

            return;

        }

        // STATUS VALIDATION

        if (!["active", "inactive"].includes(status)) {

            showMessage(
                "Invalid student status.",
                "error"
            );

            return;

        }

        registrationInProgress = true;

        saveButton.disabled = true;
        saveButton.textContent = "Registering Student...";

        let registrationCompleted = false;

        try {

            // STEP 1: CREATE STUDENT USING EXISTING SECURE RPC

            const { data, error } = await db.rpc(
                "dsms_register_student",
                {
                    p_student_id: studentId,
                    p_full_name: fullName,
                    p_class_name: className,
                    p_pin: pin,
                    p_sex: sex,
                    p_status: status
                }
            );

            if (error) throw error;

            if (!data || !data.student_id) {

                throw new Error(
                    "Student was created, but the registration response was incomplete. Check the student record before trying again."
                );

            }

            registrationCompleted = true;

            // STEP 2: SAVE DEPARTMENT
            // The existing registration RPC does not accept
            // a department parameter, so update the new record.

            const { error: departmentError } = await db
                .from("students")
                .update({
                    department: department
                })
                .eq("student_id", studentId);

            if (departmentError) {

                console.error(
                    "Department update error:",
                    departmentError
                );

                showMessage(
                    "Student account was created successfully, but the department could not be saved. Do not register this student again. Please check the student's record and administrator update permissions.",
                    "error"
                );

                return;

            }

            // SUCCESS

            showMessage(
                "Student registered successfully! Student ID: " +
                data.student_id +
                (sssStudent ? " | Department: " + department : ""),
                "success"
            );

            studentForm.reset();

            updateDepartmentField();

            console.log("DSMS Student Registered:", data);

        } catch (error) {

            console.error("Registration error:", error);

            if (registrationCompleted) {

                showMessage(
                    "The student account was created, but an additional update failed. Do not register the student again. Error: " +
                    error.message,
                    "error"
                );

            } else if (error.code === "23505") {

                showMessage(
                    "This Student ID is already registered.",
                    "error"
                );

            } else {

                showMessage(
                    "Registration failed: " + error.message,
                    "error"
                );

            }

        } finally {

            registrationInProgress = false;

            saveButton.disabled = false;
            saveButton.textContent = "Register Student";

        }

    });

    updateDepartmentField();

});
