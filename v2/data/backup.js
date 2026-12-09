import { SCHEMA_VERSION, migrateLegacyData, normalizeData } from "./schema.js";
const BACKUP_FORMAT="my-expenses-backup";
export function createBackup(data,exportedAt=new Date().toISOString()){return {format:BACKUP_FORMAT,schemaVersion:SCHEMA_VERSION,exportedAt,data:normalizeData(data)}}
export function serializeBackup(data){return JSON.stringify(createBackup(data),null,2)}
export function parseBackup(text){
  let parsed;
  try{parsed=JSON.parse(text)}catch{throw new Error("ไฟล์สำรองไม่ใช่ JSON ที่ถูกต้อง")}
  // Previous app exports used a plain { entries, templates } object without a format/version wrapper.
  if(parsed&&Array.isArray(parsed.entries)&&Array.isArray(parsed.templates))return migrateLegacyData(parsed);
  if(parsed?.format!==BACKUP_FORMAT||!parsed.data||typeof parsed.data!=="object")throw new Error("รูปแบบไฟล์สำรองไม่รองรับ");
  if(!Number.isInteger(parsed.schemaVersion)||parsed.schemaVersion>SCHEMA_VERSION)throw new Error("ไฟล์สำรองมาจากแอปเวอร์ชันใหม่กว่า");
  return migrateLegacyData(parsed.data);
}
export function downloadBackup(data,filename="my-expenses-backup.json"){const blob=new Blob([serializeBackup(data)],{type:"application/json"}),url=URL.createObjectURL(blob),anchor=document.createElement("a");anchor.href=url;anchor.download=filename;anchor.click();URL.revokeObjectURL(url)}
