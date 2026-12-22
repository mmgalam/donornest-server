import { Request, Response } from "express";
import districtsRaw from "../../data/districts.json";
import upazilasRaw from "../../data/upazilas.json";

interface RawTable<T> {
  type?: string;
  data?: T[];
}

interface District {
  id: string;
  name: string;
  bn_name: string;
}

interface Upazila {
  id: string;
  district_id: string;
  name: string;
  bn_name: string;
}

const extract = <T>(raw: unknown): T[] => {
  if (!Array.isArray(raw)) return [];
  const table = (raw as RawTable<T>[]).find((item) => item?.type === "table");
  return Array.isArray(table?.data) ? table.data : (raw as T[]);
};

const districts: District[] = extract<District>(districtsRaw)
  .map((d) => ({
    id: String(d.id),
    name: d.name,
    bn_name: d.bn_name,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const upazilas: Upazila[] = extract<Upazila>(upazilasRaw)
  .map((u) => ({
    id: String(u.id),
    district_id: String(u.district_id),
    name: u.name,
    bn_name: u.bn_name,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const upazilasByDistrict = new Map<string, Upazila[]>();
for (const u of upazilas) {
  const list = upazilasByDistrict.get(u.district_id) ?? [];
  list.push(u);
  upazilasByDistrict.set(u.district_id, list);
}

export const getDistricts = (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.json(districts);
};

export const getUpazilas = (req: Request, res: Response) => {
  const districtId =
    typeof req.query.districtId === "string" ? req.query.districtId.trim() : "";

  const result = districtId
    ? (upazilasByDistrict.get(districtId) ?? [])
    : upazilas;

  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.json(result);
};
