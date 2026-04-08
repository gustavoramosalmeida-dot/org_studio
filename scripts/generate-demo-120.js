/**
 * Gera snapshot demo-120.json com exatamente 120 pessoas.
 * Uso: node scripts/generate-demo-120.js
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.join(__dirname, "..", "public", "snapshots", "demo-120.json");

const NOMES = [
  "Ana", "Bruno", "Caio", "Carlos", "Daniela", "Eduardo", "Fernanda", "Gabriel", "Helena", "Igor",
  "Julia", "Lucas", "Mariana", "Nicolas", "Olivia", "Pedro", "Rafaela", "Ricardo", "Sandra", "Thiago",
  "Amanda", "Beatriz", "Diego", "Elisa", "Felipe", "Gustavo", "Isabela", "João", "Larissa", "Marcos",
  "Natália", "Paulo", "Renata", "Sergio", "Tatiana", "Vinicius", "Camila", "André", "Bianca", "Davi",
];
const SOBRENOMES = [
  "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira", "Lima", "Gomes",
  "Costa", "Ribeiro", "Martins", "Carvalho", "Rocha", "Almeida", "Nascimento", "Araújo", "Melo", "Barbosa",
  "Cardoso", "Correia", "Dias", "Castro", "Cavalcanti", "Freitas", "Lopes", "Mendes", "Nunes", "Teixeira",
  "Vieira", "Monteiro", "Moreira", "Soares", "Fernandes", "Vargas", "Azevedo", "Machado", "Ramos", "Pinto",
];

const TITLES_DEV = ["Analista", "Engenheiro de Software", "Desenvolvedor", "Desenvolvedor Sênior", "Tech Lead"];
const TITLES_DEVOPS = ["Engenheiro de DevOps", "Analista de Infraestrutura", "SRE", "Especialista em Cloud", "Analista de Segurança"];

function pick(arr, i) {
  return arr[i % arr.length];
}

function slug(s) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, "-");
}

function buildPerson(id, displayName, jobTitle, department, managerId) {
  const mail = `${slug(displayName).replace(/-/g, ".")}@brq.com`;
  return {
    id,
    displayName,
    jobTitle,
    department,
    mail,
    userPrincipalName: mail,
  };
}

function buildSnapshot() {
  const peopleById = {};
  const baselineManagerById = {};

  const add = (id, displayName, jobTitle, department, managerId) => {
    peopleById[id] = buildPerson(id, displayName, jobTitle, department, managerId);
    baselineManagerById[id] = managerId;
  };

  add("ricardo", "Ricardo", "Gerente de Operações", "BRQ", null);
  add("bruno", "Bruno", "Gerente de Projeto", "Cloud/IA", "ricardo");
  add("caio", "Caio", "Coordenador Dev", "Cloud/IA", "bruno");
  add("lucas", "Lucas", "Coordenador DevOps", "Cloud/IA", "bruno");
  add("gustavo", "Gustavo", "Coordenador Dev", "Cloud/IA", "bruno");

  let idx = 0;
  for (let i = 1; i <= 39; i++) {
    const id = `caio-${String(i).padStart(2, "0")}`;
    const displayName = `${pick(NOMES, idx)} ${pick(SOBRENOMES, idx + 1)}`;
    add(id, displayName, pick(TITLES_DEV, idx), "Dev", "caio");
    idx++;
  }
  for (let i = 1; i <= 38; i++) {
    const id = `lucas-${String(i).padStart(2, "0")}`;
    const displayName = `${pick(NOMES, idx)} ${pick(SOBRENOMES, idx + 1)}`;
    add(id, displayName, pick(TITLES_DEVOPS, idx), "DevOps", "lucas");
    idx++;
  }
  for (let i = 1; i <= 38; i++) {
    const id = `gustavo-${String(i).padStart(2, "0")}`;
    const displayName = `${pick(NOMES, idx)} ${pick(SOBRENOMES, idx + 1)}`;
    add(id, displayName, pick(TITLES_DEV, idx), "Dev", "gustavo");
    idx++;
  }

  return {
    snapshotId: "demo-120",
    rootId: "ricardo",
    peopleById,
    baselineManagerById,
  };
}

function validate(snapshot) {
  const ids = Object.keys(snapshot.peopleById);
  const managerIds = Object.keys(snapshot.baselineManagerById);
  const errors = [];
  if (ids.length !== 120) errors.push(`peopleById length ${ids.length} !== 120`);
  if (managerIds.length !== 120) errors.push(`baselineManagerById length ${managerIds.length} !== 120`);
  if (!snapshot.peopleById[snapshot.rootId]) errors.push("rootId not in peopleById");
  const allIds = new Set(ids);
  for (const id of managerIds) {
    if (!allIds.has(id)) errors.push(`baselineManagerById key ${id} not in peopleById`);
  }
  for (const [id, managerId] of Object.entries(snapshot.baselineManagerById)) {
    if (managerId != null && !allIds.has(managerId)) errors.push(`managerId ${managerId} for ${id} not in peopleById`);
  }
  return errors;
}

function distribution(snapshot) {
  const byManager = { ricardo: 0, bruno: 0, caio: 0, lucas: 0, gustavo: 0 };
  for (const managerId of Object.values(snapshot.baselineManagerById)) {
    if (managerId && byManager[managerId] !== undefined) byManager[managerId]++;
  }
  return byManager;
}

const snapshot = buildSnapshot();
const errors = validate(snapshot);
if (errors.length) {
  console.error("Validation failed:", errors);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(snapshot, null, 2), "utf8");

console.log("Arquivo gerado:", OUT_PATH);
console.log("Total peopleById:", Object.keys(snapshot.peopleById).length);
console.log("Total baselineManagerById:", Object.keys(snapshot.baselineManagerById).length);
console.log("Distribuição por manager (reportes diretos):", distribution(snapshot));
