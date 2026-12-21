"use client";

import { useState } from "react";
import {
  ChevronRight,
  Coffee,
  Dumbbell,
  ExternalLink,
  Glasses,
  GraduationCap,
  ShoppingBag,
  Stethoscope,
  Ticket,
} from "./workplace";
import type { StaffBenefit } from "@/lib/benefits/service";
import { TimeDialog } from "./time-leave";
import { WorkplaceSearch } from "./workplace";

function benefitIcon(title: string) {
  if (/health|dental|medical/i.test(title)) return Stethoscope;
  if (/fitness|gym|sport/i.test(title)) return Dumbbell;
  if (/vision|optical|glasses/i.test(title)) return Glasses;
  if (/course|learn|education/i.test(title)) return GraduationCap;
  if (/coffee|lunch|food|dining/i.test(title)) return Coffee;
  if (/shop|store/i.test(title)) return ShoppingBag;
  return Ticket;
}

export function EmployeeBenefits({ benefits }: { benefits: StaffBenefit[] }) {
  const [query, setQuery] = useState("");
  const [selected, select] = useState("");
  const offer = benefits.find((b) => b.id === selected);
  const visible = benefits.filter((b) =>
    [b.title, b.description, b.discountText]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="time-leave workplace">
      <div className="tl-intro">
        <div>
          <h1>Benefits</h1>
          <p>Explore discounts and offers from your company.</p>
        </div>
        <WorkplaceSearch label="Search benefits" query={query} change={setQuery} />
      </div>
      <div className="wp-offers tl-wide">
        {visible.map((b) => {
          const Icon = benefitIcon(b.title);
          return (
            <button key={b.id} className="tl-card wp-offer" onClick={() => select(b.id)}>
              <span className="wp-icon">
                <Icon />
              </span>
              <h2>{b.title}</h2>
              {b.discountText && <strong>{b.discountText}</strong>}
              {b.description && <p className="line-clamp-3">{b.description}</p>}
              <span className="tl-link mt-auto">
                View offer <ChevronRight />
              </span>
            </button>
          );
        })}
        {!visible.length && (
          <p className="tl-card tl-wide tl-empty">
            {benefits.length
              ? "No matching benefits. Try another search."
              : "No benefits yet. Offers from HR will appear here."}
          </p>
        )}
      </div>
      {offer && (
        <TimeDialog title={offer.title} close={() => select("")}>
          {offer.discountText && <strong>{offer.discountText}</strong>}
          {offer.description && <p className="whitespace-pre-wrap">{offer.description}</p>}
          {offer.url ? (
            <a className="tl-primary" href={offer.url} target="_blank" rel="noopener noreferrer">
              Open offer <ExternalLink />
            </a>
          ) : (
            <button className="tl-outline" onClick={() => select("")}>
              Back to benefits
            </button>
          )}
        </TimeDialog>
      )}
    </div>
  );
}
