package main

import (
	"log"
	"net/http"
	"os"

	"github.com/akiyaowner/backend/internal/auth"
	"github.com/akiyaowner/backend/internal/deepl"
	"github.com/akiyaowner/backend/internal/middleware"
	"github.com/akiyaowner/backend/internal/stripe"
	"github.com/akiyaowner/backend/pkg/convex"
	"github.com/go-chi/chi/v5"
	chimiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"
)

func main() {
	// Load environment variables
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	// Initialize Convex client
	convexClient := convex.NewClient()

	// Initialize services
	authService := auth.NewService(convexClient)
	stripeService := stripe.NewService()
	deeplService := deepl.NewService()

	// Router setup
	r := chi.NewRouter()

	// Middleware
	r.Use(chimiddleware.Logger)
	r.Use(chimiddleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{os.Getenv("FRONTEND_URL")},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	// Public routes
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("OK"))
	})

	// Authentication routes
	r.Route("/auth", func(r chi.Router) {
		r.Get("/line", authService.HandleLINELogin)
		r.Get("/line/callback", authService.HandleLINECallback)
		r.Post("/email/send", authService.SendMagicLink)
		r.Post("/email/verify", authService.VerifyMagicLink)
		r.Post("/refresh", authService.RefreshToken)
	})

	// Stripe webhook (must be before auth middleware)
	r.Post("/webhooks/stripe", stripeService.HandleWebhook)

	// Protected routes
	r.Group(func(r chi.Router) {
		r.Use(middleware.Auth)

		// User routes
		r.Get("/api/me", authService.GetCurrentUser)

		// Subscription routes (buyers only)
		r.Route("/api/subscription", func(r chi.Router) {
			r.Use(middleware.RequireRole("buyer"))
			r.Post("/create-checkout", stripeService.CreateCheckoutSession)
			r.Post("/create-portal", stripeService.CreatePortalSession)
			r.Get("/status", stripeService.GetSubscriptionStatus)
		})

		// Translation routes (authenticated users)
		r.Post("/api/translate", deeplService.Translate)
	})

	// Start server
	log.Printf("🚀 Server starting on port %s", port)
	log.Printf("🌍 Frontend URL: %s", os.Getenv("FRONTEND_URL"))
	log.Printf("📦 Environment: %s", os.Getenv("ENVIRONMENT"))

	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
