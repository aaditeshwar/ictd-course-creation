/**
 * Renders student-projects.html from data/student-projects.csv.
 */

const STUDENT_PROJECTS_CSV = `${DATA_PREFIX}student-projects.csv`;
const STUDENT_FINAL_REPORTS_CSV = `${DATA_PREFIX}student-projects-final-reports.csv`;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r") {
      // skip
    } else if (char === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") {
        rows.push(row);
      }
      row = [];
    } else {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function isMissingStudentName(name) {
  const normalized = String(name || "").trim().toUpperCase();
  return !normalized || normalized === "NA" || normalized === "N/A";
}

function formatStudentNames(name1, name2) {
  const students = [name1, name2]
    .map((name) => String(name || "").trim())
    .filter((name) => !isMissingStudentName(name));
  return students.join(", ");
}

function normalizeAttachmentUrl(url) {
  const trimmed = String(url || "").trim();
  if (!trimmed || /^na$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function csvRowsToProjects(rows) {
  if (!rows.length) {
    return [];
  }

  const dataRows = rows.slice(1);

  return dataRows
    .map((cells, index) => ({
      timestamp: cells[0] || "",
      name1: cells[1] || "",
      email1: cells[2] || "",
      name2: cells[3] || "",
      email2: cells[4] || "",
      caseStudyId: cells[5] || "",
      title: cells[6] || "",
      description: cells[7] || "",
      attachmentUrl: normalizeAttachmentUrl(cells[8]),
      finalReportUrl: null,
      rowNumber: index + 2,
    }))
    .filter((project) => project.title.trim() && project.attachmentUrl);
}

function csvRowsToFinalReports(rows) {
  if (!rows.length) {
    return new Map();
  }

  const byId = new Map();
  for (const cells of rows.slice(1)) {
    const id = String(cells[1] || "").trim();
    const reportUrl = normalizeAttachmentUrl(cells[2]);
    if (!id || !reportUrl) {
      continue;
    }
    byId.set(id, reportUrl);
  }
  return byId;
}

function mergeFinalReports(projects, reportsById) {
  const projectIds = new Set(
    projects.map((project) => project.caseStudyId.trim()).filter(Boolean)
  );

  const unmatchedFinalReports = [];
  for (const id of reportsById.keys()) {
    if (!projectIds.has(id)) {
      unmatchedFinalReports.push(id);
    }
  }

  const projectsWithoutFinalReport = [];
  for (const project of projects) {
    const id = project.caseStudyId.trim();
    const reportUrl = reportsById.get(id) || null;
    project.finalReportUrl = reportUrl;
    if (id && !reportUrl) {
      projectsWithoutFinalReport.push(id);
    }
  }

  return { unmatchedFinalReports, projectsWithoutFinalReport };
}

function renderProject(project, index) {
  const article = document.createElement("article");
  article.className = "student-project";
  article.id = `project-${index + 1}`;

  const title = document.createElement("h2");
  title.className = "student-project__title";
  title.textContent = project.title;
  article.appendChild(title);

  const students = document.createElement("p");
  students.className = "student-project__students";
  const studentNames = formatStudentNames(project.name1, project.name2);
  students.textContent = studentNames || "Students not listed";
  article.appendChild(students);

  if (project.caseStudyId.trim()) {
    const caseStudy = document.createElement("p");
    caseStudy.className = "student-project__case-study";
    caseStudy.innerHTML =
      `<span class="student-project__label">Case study</span> ` +
      `<code>${escapeHtml(project.caseStudyId.trim())}</code>`;
    article.appendChild(caseStudy);
  }

  if (project.description.trim()) {
    const description = document.createElement("div");
    description.className = "student-project__description";
    description.textContent = project.description.trim();
    article.appendChild(description);
  }

  const attachmentHeading = document.createElement("h3");
  attachmentHeading.className = "student-project__attachment-heading";
  attachmentHeading.textContent = "Materials";
  article.appendChild(attachmentHeading);

  const attachments = document.createElement("ul");
  attachments.className = "student-project__attachments";

  const positionItem = document.createElement("li");
  const positionLink = document.createElement("a");
  positionLink.className = "student-project__attachment";
  positionLink.href = project.attachmentUrl;
  positionLink.target = "_blank";
  positionLink.rel = "noopener noreferrer";
  positionLink.textContent = "Position paper";
  positionItem.appendChild(positionLink);
  attachments.appendChild(positionItem);

  const reportItem = document.createElement("li");
  if (project.finalReportUrl) {
    const reportLink = document.createElement("a");
    reportLink.className = "student-project__attachment";
    reportLink.href = project.finalReportUrl;
    reportLink.target = "_blank";
    reportLink.rel = "noopener noreferrer";
    reportLink.textContent = "Final report";
    reportItem.appendChild(reportLink);
  } else {
    const missing = document.createElement("span");
    missing.className = "student-project__attachment-missing";
    missing.textContent = "Final report not submitted";
    reportItem.appendChild(missing);
  }
  attachments.appendChild(reportItem);

  article.appendChild(attachments);

  return article;
}

function renderProjects(projects, container) {
  container.innerHTML = "";

  if (!projects.length) {
    container.innerHTML = "<p>No student projects listed yet.</p>";
    return;
  }

  for (const [index, project] of projects.entries()) {
    container.appendChild(renderProject(project, index));
  }
}

async function initStudentProjectsPage() {
  setActiveNav("student-projects");
  if (guardFileProtocol()) {
    return;
  }

  try {
    const [projectsText, reportsText] = await Promise.all([
      fetchText(STUDENT_PROJECTS_CSV),
      fetchText(STUDENT_FINAL_REPORTS_CSV),
    ]);
    const projects = csvRowsToProjects(parseCsv(projectsText));
    const reportsById = csvRowsToFinalReports(parseCsv(reportsText));
    const { unmatchedFinalReports, projectsWithoutFinalReport } =
      mergeFinalReports(projects, reportsById);

    if (unmatchedFinalReports.length || projectsWithoutFinalReport.length) {
      console.warn("Student project ID mismatches", {
        unmatchedFinalReports,
        projectsWithoutFinalReport,
      });
    }

    renderProjects(projects, document.getElementById("student-projects-content"));
  } catch (error) {
    console.error(error);
    showLoadError(
      `Could not load student projects: ${error.message}. ` +
      "Serve the site over HTTP (see site/README.md)."
    );
  }
}

document.addEventListener("DOMContentLoaded", initStudentProjectsPage);
