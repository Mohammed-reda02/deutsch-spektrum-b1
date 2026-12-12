      function applyTailwindConfig() {
        if (!window.tailwind) return;
        tailwind.config = {
          darkMode: "class",
          theme: {
            extend: {
              fontFamily: {
                ar: ["Cairo", "Segoe UI", "Tahoma", "sans-serif"],
                de: ["Inter", "Segoe UI", "Arial", "sans-serif"],
              },
              colors: {
                brand: {
                  50: "#e3f2fd",
                  100: "#dbeeff",
                  600: "#0b3d91",
                  700: "#0a347b",
                  800: "#092d69",
                  900: "#071f4a",
                },
                tealAccent: {
                  50: "#ecfdf5",
                  600: "#007a3d",
                  700: "#065f46",
                },
              },
            },
          },
        };
      }