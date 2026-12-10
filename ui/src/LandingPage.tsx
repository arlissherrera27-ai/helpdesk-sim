
import { COLORS, TEXT, SPACE, BUTTON, CARD } from "./uiSystem";

const trainingModes = [
  {
    name: "Practice Mode",
    color: COLORS.practice,
    description:
      "Learn troubleshooting procedures with educational explanations and optional assistance.",
  },
  {
    name: "Assessment Mode",
    color: COLORS.assessment,
    description:
      "Test your ability to complete troubleshooting procedures independently and review your performance.",
  },
  {
    name: "Investigation Mode",
    color: COLORS.primary,
    description:
      "Investigate incoming support tickets without knowing the underlying problem beforehand. Currently available for selected scenarios.",
  },
];

const exampleTickets = [
  "Password Reset & Account Lockout",
  "Wi-Fi, DHCP & Network Connectivity",
  "Email & Outlook Troubleshooting",
  "Printer & Peripheral Issues",
  "Windows & Desktop Support",
  "Browser & Application Problems",
];

const enhancedScenarios = [
  {
    category: "Network",
    scenarios: [
      "DHCP Address Renewal",
      "DNS Cache — Website Not Opening",
      "TCP Port Connectivity — Company Application Cannot Connect",
      "Active Network Connections — Application Port Conflict",
    ],
  },
  {
    category: "Account / Access",
    scenarios: [
      "Active Directory — Locked Employee Account",
    ],
  },
  {
    category: "Hardware / Peripherals",
    scenarios: [
      "Network Printer Not Printing",
    ],
  },
  {
    category: "Device / Performance",
    scenarios: [
      "Computer Running Slowly",
    ],
  },
];

const recentImprovements = [
  "Improved simulator layout and readability.",
  "Color-coded customer, technician and system responses.",
  "More compact ticket and command entry sections.",
  "Improved educational wording and presentation.",
  "Improved performance reporting and retry behavior.",
];

const upcomingImprovements = [
  "Improve common IT support and interview-related scenarios.",
  "Expand practical Level 1 troubleshooting coverage.",
  "Introduce interactive questions to test technical understanding.",
];

const developmentUpdate = {
  date: "December 7, 2026",
  next: "January 1–7, 2027",
};

const sectionStyle = {
  marginBottom: SPACE.xxl,
};

const headingStyle = {
  color: COLORS.text,
  fontFamily: "monospace",
  marginBottom: SPACE.md,
};

const paragraphStyle = {
  color: COLORS.body,
  lineHeight: 1.8,
  marginBottom: SPACE.md,
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns:
    "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
  gap: SPACE.md,
};

const cardStyle = {
  ...CARD.base,
  padding: SPACE.md,
  minWidth: 0,
};

const educationColor = "#5eead4";

export default function LandingPage() {
  return (
    <main
      style={{
        width: "100%",
        minHeight: "100vh",
        boxSizing: "border-box",
        padding: "24px 20px 64px",
        background: COLORS.appBg,
        color: COLORS.text,
        fontFamily: "monospace",
        textAlign: "left",
        overflowWrap: "anywhere",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: SPACE.md,
          paddingBottom: SPACE.lg,
          borderBottom: `1px solid ${COLORS.border}`,
        }}
      >
        <strong style={{ fontSize: TEXT.section }}>
          MyHelpDeskSim
        </strong>

        <a
          href="/simulator"
          style={{
            ...BUTTON.secondary,
            textDecoration: "none",
          }}
        >
          Enter Simulator →
        </a>
      </header>

      {/* 01 — WHAT IS MYHELPDESKSIM */}

      <section
        style={{
          padding: "56px 0 40px",
          maxWidth: "850px",
        }}
      >
        <div
          style={{
            color: COLORS.primary,
            fontSize: TEXT.label,
            marginBottom: SPACE.md,
          }}
        >
          INTERACTIVE IT SUPPORT TRAINING
        </div>

        <h1
          style={{
            color: COLORS.text,
            fontSize: "clamp(32px, 5vw, 56px)",
            lineHeight: 1.12,
            margin: `0 0 ${SPACE.lg}`,
            fontFamily: "monospace",
            fontWeight: 700,
          }}
        >
          Learn Help Desk Troubleshooting by Doing It.
        </h1>

        <p style={paragraphStyle}>
          MyHelpDeskSim is an interactive training environment
          designed for beginners and aspiring Level 1 IT
          support technicians.
        </p>

        <p style={paragraphStyle}>
          Practice realistic support tickets, understand
          technical procedures, interpret system results,
          and develop the troubleshooting skills needed
          for entry-level IT support interviews.
        </p>

        <a
          href="/simulator"
          style={{
            ...BUTTON.primary,
            display: "inline-block",
            padding: "14px 24px",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          Start Training →
        </a>
      </section>

      {/* 02 — WHAT'S AVAILABLE */}

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          What's Available?
        </h2>

        <p style={paragraphStyle}>
          Choose a training experience that fits your
          knowledge, confidence and learning goals.
        </p>

        <div style={gridStyle}>
          {trainingModes.map((mode) => (
            <div key={mode.name} style={cardStyle}>
              <strong style={{ color: mode.color }}>
                {mode.name}
              </strong>

              <p
                style={{
                  ...paragraphStyle,
                  fontSize: TEXT.body,
                  marginTop: SPACE.md,
                  marginBottom: 0,
                }}
              >
                {mode.description}
              </p>
            </div>
          ))}
        </div>

        <h3 style={{ marginTop: SPACE.xl }}>
          IT Support Topics
        </h3>

        <div style={gridStyle}>
          {exampleTickets.map((ticket) => (
            <div
              key={ticket}
              style={{
                ...cardStyle,
                color: COLORS.body,
                fontSize: TEXT.detail,
              }}
            >
              <span style={{ color: COLORS.practice }}>
                ✓{" "}
              </span>
              {ticket}
            </div>
          ))}
        </div>

        <h3 style={{ marginTop: SPACE.xl }}>
          Profiles & Custom Playlists
        </h3>

        <p style={paragraphStyle}>
          Create a local profile, review your training
          history and build custom playlists to practice
          multiple support tickets back-to-back.
          Profiles and playlists are stored locally and
          do not currently synchronize across devices.
        </p>

        <div
          style={{
            ...cardStyle,
            marginTop: SPACE.lg,
          }}
        >
          <strong style={{ color: educationColor }}>
            Active Development
          </strong>

          <p
            style={{
              ...paragraphStyle,
              marginTop: SPACE.sm,
              marginBottom: 0,
            }}
          >
            MyHelpDeskSim is actively being developed.
            Scenarios are available at different stages
            of educational detail. Some include enhanced
            technical output and explanations, while
            others use an earlier troubleshooting format.
          </p>
        </div>
      </section>

      {/* 03 — HOW IT WORKS */}

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          How It Works
        </h2>

        <div style={gridStyle}>
          {[
            [
              "01",
              "Receive a Ticket",
              "Review a realistic IT support problem.",
            ],
            [
              "02",
              "Troubleshoot",
              "Enter procedures and determine your next action.",
            ],
            [
              "03",
              "Understand the Results",
              "Examine system responses and technical evidence.",
            ],
            [
              "04",
              "Verify the Resolution",
              "Confirm the outcome and review your performance.",
            ],
          ].map(([number, title, description]) => (
            <div key={number} style={cardStyle}>
              <div
                style={{
                  color: COLORS.practice,
                  marginBottom: SPACE.sm,
                }}
              >
                {number}
              </div>

              <strong>{title}</strong>

              <p
                style={{
                  ...paragraphStyle,
                  fontSize: TEXT.detail,
                  marginTop: SPACE.sm,
                  marginBottom: 0,
                }}
              >
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 04 — RECOMMENDED TRAINING SCENARIOS */}

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          Recommended Training Scenarios
        </h2>

        <p style={paragraphStyle}>
          Our newest enhanced scenarios feature detailed
          technical results and educational explanations.
          These scenarios represent the training format
          we are working toward across the simulator.
        </p>

        <p style={paragraphStyle}>
          If you're new to IT support, we recommend
          beginning with these scenarios in Practice Mode.
        </p>

        <div
          style={{
            ...cardStyle,
            marginBottom: SPACE.md,
            color: COLORS.body,
            fontSize: TEXT.detail,
          }}
        >
          <strong style={{ color: educationColor }}>
            Where to find them:
          </strong>

          <div style={{ marginTop: SPACE.sm }}>
            Enter Simulator → Practice Mode →
            Standard Scenarios → Select a category
          </div>
        </div>

        <div style={gridStyle}>
          {enhancedScenarios.map((group) => (
            <div key={group.category} style={cardStyle}>
              <strong
                style={{ color: COLORS.assessment }}
              >
                {group.category}
              </strong>

              {group.scenarios.map((scenario) => (
                <div
                  key={scenario}
                  style={{
                    marginTop: SPACE.md,
                    paddingTop: SPACE.sm,
                    borderTop:
                      `1px solid ${COLORS.border}`,
                    color: COLORS.body,
                    fontSize: TEXT.body,
                    lineHeight: 1.7,
                  }}
                >
                  {scenario}
                </div>
              ))}
            </div>
          ))}
        </div>

        <p
          style={{
            ...paragraphStyle,
            marginTop: SPACE.md,
          }}
        >
          In Practice Mode,{" "}
          <span style={{ color: educationColor }}>
            Technical Explanations
          </span>{" "}
          and{" "}
          <span style={{ color: educationColor }}>
            Learn More
          </span>{" "}
          help you understand procedures, technical
          results and why each troubleshooting action matters.
        </p>
      </section>

      {/* 05 — DEVELOPMENT UPDATES */}

      <section style={sectionStyle}>
        <h2 style={headingStyle}>
          Development Updates
        </h2>

        <div
          style={{
            color: COLORS.muted,
            fontSize: TEXT.detail,
            marginBottom: SPACE.lg,
            lineHeight: 1.7,
          }}
        >
          Last updated: {developmentUpdate.date}
          <br />
          Development updates are published during
          the first week of each month.
        </div>

        <div
          style={{
            ...cardStyle,
            marginBottom: SPACE.md,
          }}
        >
          <strong style={{ color: educationColor }}>
            Recent Improvements
          </strong>

          <ul
            style={{
              color: COLORS.body,
              lineHeight: 1.8,
              paddingLeft: "20px",
              marginBottom: 0,
            }}
          >
            {recentImprovements.map((improvement) => (
              <li key={improvement}>
                {improvement}
              </li>
            ))}
          </ul>
        </div>

        <div
          style={{
            ...cardStyle,
            marginBottom: SPACE.md,
          }}
        >
          <strong style={{ color: educationColor }}>
            Current Development Focus
          </strong>

          <p
            style={{
              ...paragraphStyle,
              marginTop: SPACE.sm,
              marginBottom: 0,
            }}
          >
            We are prioritizing common Level 1 IT support
            problems and technical skills relevant to
            entry-level IT interviews. Our goal is to help
            users become more confident and interview-ready.
          </p>
        </div>

        <div style={cardStyle}>
          <strong style={{ color: educationColor }}>
            Coming Next
          </strong>

          <ol
            style={{
              color: COLORS.body,
              lineHeight: 1.8,
              paddingLeft: "20px",
            }}
          >
            {upcomingImprovements.map((improvement) => (
              <li key={improvement}>
                {improvement}
              </li>
            ))}
          </ol>

          <p
            style={{
              color: COLORS.muted,
              fontSize: TEXT.detail,
              lineHeight: 1.7,
            }}
          >
            Interactive knowledge questions are planned
            to expand the existing Learn More experience.
            This feature is not currently available.
          </p>
        </div>

        <div
          style={{
            marginTop: SPACE.md,
            color: COLORS.muted,
            fontSize: TEXT.detail,
            lineHeight: 1.7,
          }}
        >
          Next development update:{" "}
          <strong style={{ color: COLORS.text }}>
            {developmentUpdate.next}
          </strong>

          <p style={{ marginTop: SPACE.xs }}>
            Update dates are for development news,
            not guaranteed feature releases.
          </p>
        </div>
      </section>

      {/* 06 — PRIVACY & FEEDBACK */}

      <section
        style={{
          ...sectionStyle,
          paddingTop: SPACE.lg,
          borderTop: `1px solid ${COLORS.border}`,
        }}
      >
        <h2 style={headingStyle}>
          Privacy & Feedback
        </h2>

        <h3>Training Analytics</h3>

        <p style={paragraphStyle}>
          MyHelpDeskSim records which training scenarios
          are played and whether they are completed,
          passed, failed, retried or quit.
          This information helps improve the training
          experience. Training analytics do not record
          player names or identities. Vercel Web Analytics
          is also used to measure website traffic.
        </p>

        <h3>Help Improve MyHelpDeskSim</h3>

        <p style={paragraphStyle}>
          Encountered a problem, unclear explanation
          or unrealistic troubleshooting response?
          Use the Suggestion / Feedback feature inside
          the simulator to share your experience.
        </p>

        <p
          style={{
            color: COLORS.muted,
            fontSize: TEXT.detail,
            lineHeight: 1.7,
          }}
        >
          MyHelpDeskSim is a simulated learning environment
          designed to complement IT education and practical
          experience.
        </p>
      </section>

      {/* 07 — START TRAINING */}

      <section
        style={{
          padding: `${SPACE.xxl} ${SPACE.md}`,
          textAlign: "center",
          borderTop: `1px solid ${COLORS.border}`,
        }}
      >
        <h2 style={headingStyle}>
          Ready to Work Your First Ticket?
        </h2>

        <p style={paragraphStyle}>
          Choose a training mode, select a support
          ticket and begin troubleshooting.
        </p>

        <a
          href="/simulator"
          style={{
            ...BUTTON.primary,
            display: "inline-block",
            padding: "14px 24px",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          Enter Simulator →
        </a>
      </section>
    </main>
  );
}
