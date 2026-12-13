
document.addEventListener("DOMContentLoaded", async function () {

    const db = window.dsmsSupabase;

    const periodSelect = document.getElementById("periodSelect");
    const classSelect = document.getElementById("classSelect");
    const studentSelect = document.getElementById("studentSelect");
    const studentSearch = document.getElementById("studentSearch");

    const message = document.getElementById("message");
    const classInfo = document.getElementById("classInfo");
    const resultTable = document.getElementById("resultTable");
    const studentPreviewTable = document.getElementById("studentPreviewTable");
    const studentInfo = document.getElementById("studentInfo");

    const totalStudents = document.getElementById("totalStudents");
    const resultsReady = document.getElementById("resultsReady");
    const totalSubjects = document.getElementById("totalSubjects");

    const previewButton = document.getElementById("previewReportButton");
    const refreshButton = document.getElementById("refreshButton");
    const generateButton = document.getElementById("generateButton");

    let periods = [];
    let classes = [];
    let students = [];
    let subjects = [];
    let previewData = [];

    let scoreMap = new Map();
    let studentSubjects = new Map();

    let selectedPeriod = null;
    let selectedClass = null;
    let isLoading = false;

    const normalise = value =>
        String(value || "").trim().toUpperCase().replace(/\s+/g, " ");

    function showMessage(text, type = "status") {
        message.textContent = text;
        message.className = "message " + type;
    }

    function clearMessage() {
        message.textContent = "";
        message.className = "message";
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            }[char];
        });
    }

    function isSSS(className) {
        return normalise(className).startsWith("SSS");
    }

    function gradeScore(score) {
        if (score >= 75) return { grade: "A1", remark: "Excellent" };
        if (score >= 70) return { grade: "B2", remark: "Very Good" };
        if (score >= 65) return { grade: "B3", remark: "Good" };
        if (score >= 60) return { grade: "C4", remark: "Credit" };
        if (score >= 55) return { grade: "C5", remark: "Credit" };
        if (score >= 50) return { grade: "C6", remark: "Credit" };
        if (score >= 45) return { grade: "D7", remark: "Pass" };
        if (score >= 40) return { grade: "E8", remark: "Pass" };
        return { grade: "F9", remark: "Fail" };
    }

    function validScore(value) {
        return value !== null &&
            value !== undefined &&
            value !== "" &&
            Number.isFinite(Number(value)) &&
            Number(value) >= 0;
    }

    function formatScore(value) {
        return Number(value).toFixed(1).replace(/\.0$/, "");
    }

    function ordinal(position) {
        const lastTwo = position % 100;

        if (lastTwo >= 11 && lastTwo <= 13) {
            return position + "th";
        }

        switch (position % 10) {
            case 1: return position + "st";
            case 2: return position + "nd";
            case 3: return position + "rd";
            default: return position + "th";
        }
    }

    async function verifyAdmin() {
        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = "adml.html";
            return false;
        }

        const { data: admin, error } = await db
            .from("admin_users")
            .select("user_id")
            .eq("user_id", authData.user.id)
            .maybeSingle();

        if (error || !admin) {
            showMessage(
                "Access denied. Administrator account required.",
                "error"
            );
            return false;
        }

        return true;
    }

    async function loadPeriods() {
        const { data, error } = await db
            .from("academic_periods")
            .select("id, academic_session, term, is_current")
            .order("academic_session", { ascending: false });

        if (error) throw error;

        periods = data || [];

        periodSelect.innerHTML =
            '<option value="">Select Academic Period</option>';

        periods.forEach(period => {
            const option = document.createElement("option");

            option.value = period.id;
            option.textContent =
                `${period.academic_session} - ${period.term}`;

            periodSelect.appendChild(option);

            if (period.is_current) {
                periodSelect.value = period.id;
            }
        });
    }

    async function loadClasses() {
        const { data, error } = await db
            .from("classes")
            .select("id, class_name, is_active")
            .eq("is_active", true)
            .order("class_name");

        if (error) throw error;

        classes = data || [];

        classSelect.innerHTML =
            '<option value="">Select Class</option>';

        classes.forEach(item => {
            const option = document.createElement("option");

            option.value = item.id;
            option.textContent = item.class_name;

            classSelect.appendChild(option);
        });
    }

    function resetPreview() {
        students = [];
        subjects = [];
        previewData = [];

        scoreMap.clear();
        studentSubjects.clear();

        totalStudents.textContent = "0";
        resultsReady.textContent = "0";
        totalSubjects.textContent = "0";

        resultTable.innerHTML =
            '<tr><td colspan="6" class="empty">No preview loaded yet.</td></tr>';

        studentPreviewTable.innerHTML =
            '<tr><td colspan="7" class="empty">Select a student to view individual scores.</td></tr>';

        studentSelect.innerHTML =
            '<option value="">Load the class preview first</option>';

        studentSelect.disabled = true;
        studentSearch.value = "";
        studentInfo.style.display = "none";

        generateButton.disabled = true;
    }

    // =================================================
    // LOAD SUBJECTS FOR EACH STUDENT
    // =================================================

    async function loadClassSubjects(className, classID) {

        // Ordinary classes continue using subjects.class_id.
        if (!isSSS(className)) {

            const { data, error } = await db
                .from("subjects")
                .select("id, subject_name, class_id, is_active")
                .eq("class_id", classID)
                .eq("is_active", true)
                .order("subject_name");

            if (error) throw error;

            subjects = data || [];

            students.forEach(student => {
                studentSubjects.set(student.id, [...subjects]);
            });

            return;
        }

        // SSS subjects must come from class_subjects.
        // This is what separates Science, Arts and Commercial.

        const { data: assignmentData, error: assignmentError } =
            await db
                .from("class_subjects")
                .select("id, class_name, department, subject_id")
                .eq("class_name", className);

        if (assignmentError) throw assignmentError;

        const allAssignments = assignmentData || [];

        if (!allAssignments.length) {
            throw new Error(
                "No SSS subject assignments were found for " +
                className +
                ". Please check Manage Subjects."
            );
        }

        const subjectIDs = [
            ...new Set(allAssignments.map(item => item.subject_id))
        ];

        const { data: subjectData, error: subjectError } = await db
            .from("subjects")
            .select("id, subject_name, class_id, is_active")
            .in("id", subjectIDs)
            .eq("is_active", true)
            .order("subject_name");

        if (subjectError) throw subjectError;

        const activeSubjects = subjectData || [];

        const subjectLookup = new Map(
            activeSubjects.map(subject => [subject.id, subject])
        );

        // Every SSS student gets their own correct subject list.
        students.forEach(student => {

            const department = normalise(student.department);

            if (!["SCIENCE", "ARTS", "COMMERCIAL"].includes(department)) {
                throw new Error(
                    student.full_name +
                    " (" + student.student_id +
                    ") has no valid SSS department. " +
                    "Please correct the student's department in All Students."
                );
            }

            const matchingAssignments = allAssignments.filter(assignment => {

                const assignedDepartment =
                    normalise(assignment.department);

                const isCommon =
                    assignment.department === null ||
                    assignedDepartment === "ALL" ||
                    assignedDepartment === "ALL DEPARTMENTS";

                return isCommon || assignedDepartment === department;
            });

            const uniqueSubjects = new Map();

            matchingAssignments.forEach(assignment => {
                const subject = subjectLookup.get(assignment.subject_id);

                if (subject) {
                    uniqueSubjects.set(subject.id, subject);
                }
            });

            const studentSubjectList = [...uniqueSubjects.values()]
                .sort((a, b) =>
                    a.subject_name.localeCompare(b.subject_name)
                );

            if (!studentSubjectList.length) {
                throw new Error(
                    "No active subjects found for " +
                    student.full_name +
                    " in the " + department + " department."
                );
            }

            studentSubjects.set(student.id, studentSubjectList);
        });

        // Overall list is used for loading scores and displaying counts.
        const allUniqueSubjects = new Map();

        studentSubjects.forEach(list => {
            list.forEach(subject => {
                allUniqueSubjects.set(subject.id, subject);
            });
        });

        subjects = [...allUniqueSubjects.values()]
            .sort((a, b) =>
                a.subject_name.localeCompare(b.subject_name)
            );
    }

    // =================================================
    // INDIVIDUAL STUDENT PREVIEW
    // =================================================

    function getStudentPreview(studentId) {

        const student = students.find(item => item.id === studentId);

        if (!student) return null;

        const requiredSubjects = studentSubjects.get(student.id) || [];

        const records = requiredSubjects.map(subject => {

            const key = `${student.id}_${subject.id}`;
            const score = scoreMap.get(key);

            if (
                !score ||
                !validScore(score.ca_score) ||
                !validScore(score.exam_score)
            ) {
                return {
                    subject,
                    complete: false
                };
            }

            const ca = Number(score.ca_score);
            const exam = Number(score.exam_score);
            const total = ca + exam;

            if (total > 100) {
                return {
                    subject,
                    complete: false
                };
            }

            const grading = gradeScore(total);

            return {
                subject,
                ca,
                exam,
                total,
                grade: grading.grade,
                remark: grading.remark,
                complete: true
            };
        });

        const completeRecords = records.filter(item => item.complete);

        const totalScore = completeRecords.reduce(
            (sum, item) => sum + item.total,
            0
        );

        // Average is based on the number of subjects
        // assigned to THIS student's department.
        const average = completeRecords.length
            ? totalScore / completeRecords.length
            : 0;

        return {
            student,
            records,
            completeRecords,
            totalScore,
            average,
            ready: records.length > 0 &&
                completeRecords.length === records.length
        };
    }

    // =================================================
    // CALCULATE CLASS POSITIONS USING AVERAGE
    // =================================================

    function calculatePositions() {

        const allReady = previewData.length > 0 &&
            previewData.every(item => item.ready);

        if (!allReady) {
            previewData.forEach(item => {
                item.position = null;
            });
            return;
        }

        const ranked = [...previewData].sort(
            (a, b) => b.average - a.average
        );

        let currentPosition = 0;
        let previousAverage = null;

        ranked.forEach((item, index) => {

            const roundedAverage = Number(item.average.toFixed(2));

            if (previousAverage === null ||
                roundedAverage !== previousAverage) {
                currentPosition = index + 1;
            }

            item.position = currentPosition;
            previousAverage = roundedAverage;
        });
    }

    // =================================================
    // LOAD CLASS PREVIEW
    // =================================================

    async function loadPreview() {

        if (isLoading) return;

        clearMessage();

        const periodId = periodSelect.value;
        const classID = classSelect.value;

        if (!periodId || !classID) {
            showMessage(
                "Please select both an academic period and a class.",
                "error"
            );
            return;
        }

        isLoading = true;

        previewButton.disabled = true;
        refreshButton.disabled = true;
        generateButton.disabled = true;

        resetPreview();

        try {

            selectedPeriod = periods.find(item => item.id === periodId);
            selectedClass = classes.find(item => item.id === classID);

            if (!selectedPeriod || !selectedClass) {
                throw new Error(
                    "The selected academic period or class could not be found."
                );
            }

            showMessage(
                "Loading students, department subjects and scores...",
                "status"
            );

            // Load active students.
            const { data: studentData, error: studentError } = await db
                .from("students")
                .select(
                    "id, student_id, full_name, class_name, status, department"
                )
                .eq("class_name", selectedClass.class_name)
                .eq("status", "active")
                .is("deleted_at", null)
                .order("full_name");

            if (studentError) throw studentError;

            students = studentData || [];

            if (!students.length) {
                classInfo.textContent =
                    `No active students were found in ${selectedClass.class_name}.`;

                showMessage("No active students found in this class.", "error");
                return;
            }

            // Load the correct subject list for each student.
            await loadClassSubjects(
                selectedClass.class_name,
                selectedClass.id
            );

            if (!subjects.length) {
                throw new Error(
                    "No active subjects are assigned to this class."
                );
            }

            // Build the list of subject IDs needed by these students.
            const requiredSubjectIDs = [
                ...new Set(
                    [...studentSubjects.values()]
                        .flat()
                        .map(subject => subject.id)
                )
            ];

            const studentIDs = students.map(item => item.id);

            const { data: scoreData, error: scoreError } = await db
                .from("student_scores")
                .select(
                    "id, student_id, subject_id, academic_period_id, ca_score, exam_score"
                )
                .eq("academic_period_id", periodId)
                .in("student_id", studentIDs)
                .in("subject_id", requiredSubjectIDs);

            if (scoreError) throw scoreError;

            scoreMap.clear();

            (scoreData || []).forEach(score => {
                const key = `${score.student_id}_${score.subject_id}`;
                scoreMap.set(key, score);
            });

            previewData = students.map(student =>
                getStudentPreview(student.id)
            );

            calculatePositions();

            renderClassOverview();
            populateStudentSelect();

            totalStudents.textContent = students.length;
            totalSubjects.textContent = subjects.length;

            const readyCount = previewData.filter(
                item => item.ready
            ).length;

            resultsReady.textContent = readyCount;

            classInfo.textContent =
                `${selectedClass.class_name} | ` +
                `${selectedPeriod.academic_session} | ` +
                `${selectedPeriod.term}`;

            generateButton.disabled =
                readyCount !== students.length;

            if (readyCount === students.length) {

                showMessage(
                    "Preview loaded successfully. Every student has all the subjects assigned to their department. Class positions are calculated using average percentages.",
                    "success"
                );

            } else {

                showMessage(
                    `${readyCount} of ${students.length} students have complete scores. Missing scores are checked against each student's own department subjects.`,
                    "status"
                );
            }

            if (students.length) {
                studentSelect.value = students[0].id;
                renderStudentPreview(students[0].id);
            }

        } catch (error) {

            console.error("Preview error:", error);

            showMessage(
                error.message || "Unable to load result preview.",
                "error"
            );

        } finally {

            isLoading = false;

            previewButton.disabled = false;
            refreshButton.disabled = false;
        }
    }

    // =================================================
    // CLASS OVERVIEW
    // =================================================

    function renderClassOverview() {

        resultTable.innerHTML = "";

        previewData.forEach((item, index) => {

            const row = document.createElement("tr");

            const statusHTML = item.ready
                ? '<span class="badge ready">Ready</span>'
                : '<span class="badge missing">Incomplete</span>';

            const positionText = item.position
                ? formatScore(item.average) + "% (" +
                    ordinal(item.position) + ")"
                : item.ready
                    ? formatScore(item.average) + "%"
                    : item.completeRecords.length
                        ? formatScore(item.average) + "%"
                        : "—";

            row.innerHTML = `
                <td>${index + 1}</td>
                <td>${escapeHTML(item.student.full_name)}</td>
                <td>${escapeHTML(item.student.student_id)}</td>
                <td>
                    ${item.completeRecords.length} /
                    ${(studentSubjects.get(item.student.id) || []).length}
                </td>
                <td>${positionText}</td>
                <td>${statusHTML}</td>
            `;

            resultTable.appendChild(row);
        });
    }

    // =================================================
    // STUDENT SELECT
    // =================================================

    function populateStudentSelect() {

        studentSelect.innerHTML =
            '<option value="">Select a student</option>';

        students.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;
            option.textContent =
                `${student.full_name} (${student.student_id})`;

            studentSelect.appendChild(option);
        });

        studentSelect.disabled = false;
    }

    // =================================================
    // INDIVIDUAL STUDENT REPORT PREVIEW
    // =================================================

    function renderStudentPreview(studentId) {

        const item = getStudentPreview(studentId);

        if (!item) return;

        const requiredCount =
            (studentSubjects.get(item.student.id) || []).length;

        studentInfo.style.display = "block";

        studentInfo.innerHTML = `
            <h3>${escapeHTML(item.student.full_name)}</h3>

            <p>
                <strong>Student ID:</strong>
                ${escapeHTML(item.student.student_id)}
            </p>

            <p>
                <strong>Class:</strong>
                ${escapeHTML(item.student.class_name)}
            </p>

            ${isSSS(item.student.class_name) ? `
                <p>
                    <strong>Department:</strong>
                    ${escapeHTML(item.student.department)}
                </p>
            ` : ""}

            <p>
                <strong>Subjects recorded:</strong>
                ${item.completeRecords.length} of ${requiredCount}
            </p>

            <p>
                <strong>Average:</strong>
                ${item.completeRecords.length
                    ? formatScore(item.average) + "%"
                    : "—"}
            </p>

            <p>
                <strong>Class position:</strong>
                ${item.position
                    ? ordinal(item.position)
                    : "Pending complete class scores"}
            </p>

            <p>
                <strong>Preview status:</strong>
                ${item.ready
                    ? '<span class="badge ready">Ready</span>'
                    : '<span class="badge missing">Incomplete scores</span>'}
            </p>
        `;

        studentPreviewTable.innerHTML = "";

        item.records.forEach((record, index) => {

            const row = document.createElement("tr");

            if (!record.complete) {

                row.innerHTML = `
                    <td>${index + 1}</td>
                    <td>${escapeHTML(record.subject.subject_name)}</td>
                    <td colspan="5">
                        <span class="badge missing">Score not entered</span>
                    </td>
                `;

            } else {

                row.innerHTML = `
                    <td>${index + 1}</td>
                    <td>${escapeHTML(record.subject.subject_name)}</td>
                    <td>${formatScore(record.ca)}</td>
                    <td>${formatScore(record.exam)}</td>
                    <td><strong>${formatScore(record.total)}</strong></td>
                    <td>${record.grade}</td>
                    <td>${record.remark}</td>
                `;
            }

            studentPreviewTable.appendChild(row);
        });
    }

    // =================================================
    // SEARCH STUDENTS
    // =================================================

    function filterStudents() {

        const search = studentSearch.value.trim().toLowerCase();

        const filtered = students.filter(student =>
            student.full_name.toLowerCase().includes(search) ||
            student.student_id.toLowerCase().includes(search)
        );

        studentSelect.innerHTML =
            '<option value="">Select a student</option>';

        filtered.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;
            option.textContent =
                `${student.full_name} (${student.student_id})`;

            studentSelect.appendChild(option);
        });

        studentSelect.disabled = filtered.length === 0;

        if (!filtered.length) {

            studentPreviewTable.innerHTML =
                '<tr><td colspan="7" class="empty">No matching student found.</td></tr>';

            studentInfo.style.display = "none";
            return;
        }

        studentSelect.value = filtered[0].id;
        renderStudentPreview(filtered[0].id);
    }

    // =================================================
    // GENERATE RESULTS
    // =================================================

    async function generateResults() {

        if (isLoading) return;

        if (!students.length || !subjects.length || !selectedPeriod) {
            showMessage("Load a valid class preview first.", "error");
            return;
        }

        const incomplete = previewData.filter(item => !item.ready);

        if (incomplete.length) {

            showMessage(
                "Results cannot be generated. Some students still have missing or invalid subject scores.",
                "error"
            );

            return;
        }

        const confirmed = window.confirm(
            `Generate results for ${students.length} students in ${selectedClass.class_name} for ${selectedPeriod.academic_session} - ${selectedPeriod.term}?\n\nEach student will receive results only for subjects assigned to their department.\n\nNewly generated records will remain unapproved.`
        );

        if (!confirmed) return;

        isLoading = true;

        generateButton.disabled = true;
        previewButton.disabled = true;
        refreshButton.disabled = true;

        try {

            showMessage("Checking existing results...", "status");

            const studentIDs = students.map(item => item.id);

            const { data: existingResults, error: existingError } = await db
                .from("results")
                .select("id, student_id, subject, approved")
                .in("student_id", studentIDs)
                .eq("academic_session", selectedPeriod.academic_session)
                .eq("term", selectedPeriod.term)
                .eq("assessment_type", "full_term");

            if (existingError) throw existingError;

            const existingMap = new Map();

            (existingResults || []).forEach(result => {

                existingMap.set(
                    `${result.student_id}_${result.subject}`,
                    result
                );
            });

            let inserted = 0;
            let updated = 0;
            let skippedApproved = 0;

            const totalToProcess = previewData.reduce(
                (sum, item) => sum + item.records.length,
                0
            );

            let processed = 0;

            for (const student of students) {

                const studentPreview = getStudentPreview(student.id);

                if (!studentPreview || !studentPreview.ready) {
                    throw new Error(
                        "Incomplete scores detected for " +
                        student.full_name +
                        ". Please reload the preview."
                    );
                }

                // IMPORTANT:
                // Use this student's own department subject list.
                const requiredSubjects =
                    studentSubjects.get(student.id) || [];

                for (const subject of requiredSubjects) {

                    const key = `${student.id}_${subject.id}`;
                    const score = scoreMap.get(key);

                    if (
                        !score ||
                        !validScore(score.ca_score) ||
                        !validScore(score.exam_score)
                    ) {
                        throw new Error(
                            `Invalid score found for ${student.full_name} - ${subject.subject_name}.`
                        );
                    }

                    const ca = Number(score.ca_score);
                    const exam = Number(score.exam_score);
                    const total = ca + exam;

                    if (total > 100) {
                        throw new Error(
                            `Combined score exceeds 100 for ${student.full_name} - ${subject.subject_name}.`
                        );
                    }

                    const grading = gradeScore(total);

                    const resultRecord = {
                        student_id: student.id,
                        academic_session: selectedPeriod.academic_session,
                        term: selectedPeriod.term,
                        subject: subject.subject_name,
                        score: total,
                        total_score: total,
                        grade: grading.grade,
                        remark: grading.remark,
                        approved: false,
                        assessment_type: "full_term",
                        ca_score: ca,
                        exam_score: exam
                    };

                    const existing = existingMap.get(
                        `${student.id}_${subject.subject_name}`
                    );

                    if (existing && existing.approved === true) {

                        skippedApproved++;

                    } else if (existing) {

                        const { error: updateError } = await db
                            .from("results")
                            .update(resultRecord)
                            .eq("id", existing.id)
                            .eq("approved", false);

                        if (updateError) throw updateError;

                        updated++;

                    } else {

                        const { error: insertError } = await db
                            .from("results")
                            .insert(resultRecord);

                        if (insertError) throw insertError;

                        inserted++;
                    }

                    processed++;

                    showMessage(
                        `Generating results... ${processed} of ${totalToProcess} subject records processed.`,
                        "status"
                    );
                }
            }

            showMessage(
                `Result generation completed. ${inserted} new records inserted, ${updated} unapproved records updated, and ${skippedApproved} approved records left unchanged. Each student was processed using their own department subjects. Newly generated records remain pending approval.`,
                "success"
            );

        } catch (error) {

            console.error("Generate results error:", error);

            showMessage(
                error.message || "An error occurred while generating results.",
                "error"
            );

        } finally {

            isLoading = false;

            generateButton.disabled = false;
            previewButton.disabled = false;
            refreshButton.disabled = false;
        }
    }

    // =================================================
    // EVENT LISTENERS
    // =================================================

    previewButton.addEventListener("click", loadPreview);
    refreshButton.addEventListener("click", loadPreview);
    generateButton.addEventListener("click", generateResults);

    studentSelect.addEventListener("change", function () {

        if (this.value) {
            renderStudentPreview(this.value);
        }
    });

    studentSearch.addEventListener("input", filterStudents);

    periodSelect.addEventListener("change", resetPreview);
    classSelect.addEventListener("change", resetPreview);

    // =================================================
    // INITIAL SETUP
    // =================================================

    try {

        if (!db) {
            throw new Error(
                "Supabase connection not found. Check supabase.js."
            );
        }

        const isAdmin = await verifyAdmin();

        if (!isAdmin) return;

        await Promise.all([
            loadPeriods(),
            loadClasses()
        ]);

        showMessage(
            "Academic periods and classes loaded. Select a class and click Load Class Preview.",
            "success"
        );

    } catch (error) {

        console.error("Initial loading error:", error);

        showMessage(
            error.message || "Unable to load the page.",
            "error"
        );
    }

});
