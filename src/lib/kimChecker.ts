const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const WITA_OFFSET_IN_MILLISECONDS = 8 * 60 * 60 * 1000;

type DateValue = Date | string | null | undefined;

export type TruckStatusInput = {
  jenisMuatan: string;
  kimExpiredAt: DateValue;
  keurExpiredAt: DateValue;
  stnkExpiredAt: DateValue;
  psvExpiredAt?: DateValue;
  bejanaTekanExpiredAt?: DateValue;
};

export type TruckStatus = "VALID" | "WARNING_H10" | "EXPIRED";

export type TruckStatusEvaluation = {
  status: TruckStatus;
  issues: string[];
  nearestExpiry: {
    docName: string;
    date: Date;
    daysLeft: number;
  };
};

export type DocumentExpiryEvaluation = {
  status: TruckStatus;
  date: Date;
  daysLeft: number;
};

function parseDocumentDate(value: DateValue, docName: string, required: boolean) {
  if (value === null || value === undefined || value === "") {
    if (required) {
      throw new Error(`${docName} expiry date is required.`);
    }

    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${docName} expiry date is invalid.`);
  }

  return date;
}

function requiredDocumentDate(value: DateValue, docName: string) {
  const date = parseDocumentDate(value, docName, true);
  if (!date) {
    throw new Error(`${docName} expiry date is required.`);
  }
  return date;
}

function witaDayNumber(date: Date) {
  return Math.floor(
    (date.getTime() + WITA_OFFSET_IN_MILLISECONDS) / DAY_IN_MILLISECONDS,
  );
}

export function evaluateDocumentExpiry(
  value: DateValue,
  checkedAt = new Date(),
): DocumentExpiryEvaluation {
  const date = requiredDocumentDate(value, "Document");
  const daysLeft = witaDayNumber(date) - witaDayNumber(checkedAt);

  return {
    status:
      daysLeft < 0
        ? "EXPIRED"
        : daysLeft <= 10
          ? "WARNING_H10"
          : "VALID",
    date,
    daysLeft,
  };
}

export function evaluateTruckStatus(
  truck: TruckStatusInput,
  checkedAt = new Date(),
): TruckStatusEvaluation {
  const documents = [
    {
      docName: "KIM",
      date: requiredDocumentDate(truck.kimExpiredAt, "KIM"),
    },
    {
      docName: "KEUR",
      date: requiredDocumentDate(truck.keurExpiredAt, "KEUR"),
    },
    {
      docName: "STNK",
      date: requiredDocumentDate(truck.stnkExpiredAt, "STNK"),
    },
  ];
  const missingDocuments: string[] = [];

  if (truck.jenisMuatan === "LPG") {
    const additionalDocuments = [
      {
        docName: "PSV",
        date: parseDocumentDate(truck.psvExpiredAt, "PSV", false),
      },
      {
        docName: "Bejana Tekan",
        date: parseDocumentDate(
          truck.bejanaTekanExpiredAt,
          "Bejana Tekan",
          false,
        ),
      },
    ];

    for (const document of additionalDocuments) {
      if (document.date) {
        documents.push({ docName: document.docName, date: document.date });
      } else {
        missingDocuments.push(`${document.docName} belum terdaftar`);
      }
    }
  }

  const evaluatedDocuments = documents.map((document) => ({
    ...document,
    daysLeft: evaluateDocumentExpiry(document.date, checkedAt).daysLeft,
  }));
  const nearestExpiry = evaluatedDocuments.reduce((nearest, document) =>
    document.daysLeft < nearest.daysLeft ? document : nearest,
  );
  const expiredDocuments = evaluatedDocuments.filter(
    (document) => document.daysLeft < 0,
  );
  const warningDocuments = evaluatedDocuments.filter(
    (document) => document.daysLeft >= 0 && document.daysLeft <= 10,
  );

  if (expiredDocuments.length > 0 || missingDocuments.length > 0) {
    return {
      status: "EXPIRED",
      issues: [
        ...expiredDocuments.map(
          (document) =>
            `${document.docName} Expired (lewat ${Math.abs(document.daysLeft)} hari)`,
        ),
        ...missingDocuments,
      ],
      nearestExpiry,
    };
  }

  if (warningDocuments.length > 0) {
    return {
      status: "WARNING_H10",
      issues: warningDocuments.map((document) =>
        document.daysLeft === 0
          ? `${document.docName} habis hari ini`
          : `${document.docName} habis dalam ${document.daysLeft} hari`,
      ),
      nearestExpiry,
    };
  }

  return {
    status: "VALID",
    issues: [],
    nearestExpiry,
  };
}
