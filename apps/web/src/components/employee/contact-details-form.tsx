"use client";
import { updateOwnContactAction } from "@/app/(employee)/employee/profile/address/actions";
import { DetailCard } from "./detail";
import { ProfileReview } from "./profile-review";
import { Building2 } from "@/components/portal/product-icons";
export type ContactDetailsValues = {
  phone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
};

export function ContactDetailsForm({
  stateOptions,
  values,
  country,
}: {
  stateOptions: string[];
  values: ContactDetailsValues;
  country: string | null;
}) {
  return (
    <ProfileReview
      title="Contact details"
      save={updateOwnContactAction}
      fields={[
        {
          name: "phone",
          label: "Phone",
          initial: values.phone ?? "",
          autoComplete: "tel",
          maxLength: 50,
          wide: true,
        },
        {
          name: "addressLine1",
          label: "Address line 1",
          initial: values.addressLine1 ?? "",
          autoComplete: "address-line1",
          maxLength: 200,
          wide: true,
        },
        {
          name: "addressLine2",
          label: "Address line 2",
          initial: values.addressLine2 ?? "",
          autoComplete: "address-line2",
          maxLength: 200,
          wide: true,
        },
        {
          name: "city",
          label: "City",
          initial: values.city ?? "",
          autoComplete: "address-level2",
          maxLength: 100,
        },
        {
          name: "state",
          label: "State",
          initial: values.state ?? "",
          autoComplete: "address-level1",
          options: stateOptions,
        },
        {
          name: "postcode",
          label: "Postcode",
          initial: values.postcode ?? "",
          autoComplete: "postal-code",
          maxLength: 20,
          wide: true,
        },
      ]}
      preview={(draft) => (
        <>
          <DetailCard title="Address preview" highlight icon={<Building2 />}>
            <p className="whitespace-pre-line leading-7">
              {[
                draft.addressLine1,
                draft.addressLine2,
                [draft.postcode, draft.city].filter(Boolean).join(" "),
                draft.state,
                country,
              ]
                .filter(Boolean)
                .join("\n") || "No address yet"}
            </p>
          </DetailCard>
          <DetailCard title="Check your address">
            <p className="ed-copy">
              Review your postcode and state before saving. The preview updates as you type.
            </p>
          </DetailCard>
        </>
      )}
    />
  );
}
