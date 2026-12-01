export type AccountRole = "admin" | "staff";

export type StarterAccount = {
  username: string;
  displayName: string;
  role: AccountRole;
  passwordHash: string;
};

export const STARTER_ACCOUNTS: StarterAccount[] = [
  {
    username: "yvonne",
    displayName: "Yvonne",
    role: "admin",
    passwordHash: "scrypt:xE2OgRO3ttLBaPACjkN9mQ:rqP92LWqpR-l5-uqmnxctBTB9VWkohtWmLhj8fOk7DE",
  },
  {
    username: "yuki",
    displayName: "Yuki",
    role: "staff",
    passwordHash: "scrypt:wGQAUMNB9zLdnY3RKvqNIA:hiW2QuGu2AG8oUYwOoKNi_M5n0c_B58QqxFy-lzQnkQ",
  },
];
