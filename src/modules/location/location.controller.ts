import { Request, Response } from "express";
import districtsRaw from "../../data/districts.json";
import upazilasRaw from "../../data/upazilas.json";

const extract = (raw: any): any[] => {
  const table = raw.find((item: any) => item.type === "table");
  return table ? table.data : raw;
};

const districts = extract(districtsRaw);
const upazilas = extract(upazilasRaw);

export const getDistricts = (req: Request, res: Response) => {
  res.json(
    districts.map((d: any) => ({ id: d.id, name: d.name, bn_name: d.bn_name })),
  );
};

export const getUpazilas = (req: Request, res: Response) => {
  const { districtId } = req.query;
  const result = districtId
    ? upazilas.filter((u: any) => u.district_id === String(districtId))
    : upazilas;

  res.json(
    result.map((u: any) => ({
      id: u.id,
      district_id: u.district_id,
      name: u.name,
      bn_name: u.bn_name,
    })),
  );
};
