export type Role = "admin" | "donor" | "volunteer";
export type Status = "active" | "blocked";

export interface IUser {
  name: string;
  email: string;
  image?: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  role: Role;
  status: Status;
  createdAt: Date;
  updatedAt?: Date;
}
