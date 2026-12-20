export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export const DONATION_STATUSES = ["pending", "inprogress", "done", "canceled"] as const;
export type DonationStatus = (typeof DONATION_STATUSES)[number];

export interface IDonationRequest {
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string; // YYYY-MM-DD
  donationTime: string; // HH:mm
  requestMessage: string;
  status: DonationStatus;
  donorName: string | null;
  donorEmail: string | null;
  createdAt: Date;
  updatedAt: Date;
}