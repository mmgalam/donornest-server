import { Router } from "express";
import { getDistricts, getUpazilas } from "./location.controller";

const router = Router();

router.get("/districts", getDistricts);
router.get("/upazilas", getUpazilas);

export const locationRoutes = router;
