package stripe

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"

	"github.com/stripe/stripe-go/v76"
	"github.com/stripe/stripe-go/v76/checkout/session"
	"github.com/stripe/stripe-go/v76/customer"
	portalsession "github.com/stripe/stripe-go/v76/billingportal/session"
	"github.com/stripe/stripe-go/v76/webhook"
)

type Service struct {
	secretKey     string
	webhookSecret string
	priceID       string
	frontendURL   string
}

func NewService() *Service {
	stripe.Key = os.Getenv("STRIPE_SECRET_KEY")

	return &Service{
		secretKey:     os.Getenv("STRIPE_SECRET_KEY"),
		webhookSecret: os.Getenv("STRIPE_WEBHOOK_SECRET"),
		priceID:       os.Getenv("STRIPE_PRICE_ID"),
		frontendURL:   os.Getenv("FRONTEND_URL"),
	}
}

// CreateCheckoutSession creates a new Stripe checkout session for subscription
func (s *Service) CreateCheckoutSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		UserID string `json:"user_id"`
		Email  string `json:"email"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// Create or get customer
	customerParams := &stripe.CustomerParams{
		Email: stripe.String(req.Email),
		Metadata: map[string]string{
			"convex_user_id": req.UserID,
		},
	}
	cust, err := customer.New(customerParams)
	if err != nil {
		http.Error(w, "Failed to create customer", http.StatusInternalServerError)
		return
	}

	// Create checkout session
	params := &stripe.CheckoutSessionParams{
		Customer: stripe.String(cust.ID),
		Mode:     stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				Price:    stripe.String(s.priceID),
				Quantity: stripe.Int64(1),
			},
		},
		SuccessURL: stripe.String(s.frontendURL + "/subscribe/success?session_id={CHECKOUT_SESSION_ID}"),
		CancelURL:  stripe.String(s.frontendURL + "/subscribe/cancel"),
		Metadata: map[string]string{
			"convex_user_id": req.UserID,
		},
	}

	sess, err := session.New(params)
	if err != nil {
		log.Printf("Stripe checkout session error: %v", err)
		http.Error(w, "Failed to create checkout session", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]string{
		"checkout_url": sess.URL,
		"session_id":   sess.ID,
	})
}

// CreatePortalSession creates a Stripe billing portal session
func (s *Service) CreatePortalSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		CustomerID string `json:"customer_id"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	params := &stripe.BillingPortalSessionParams{
		Customer:  stripe.String(req.CustomerID),
		ReturnURL: stripe.String(s.frontendURL + "/dashboard"),
	}

	sess, err := portalsession.New(params)
	if err != nil {
		http.Error(w, "Failed to create portal session", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]string{
		"portal_url": sess.URL,
	})
}

// GetSubscriptionStatus returns the current subscription status
func (s *Service) GetSubscriptionStatus(w http.ResponseWriter, r *http.Request) {
	// TODO: Get user from context
	// TODO: Query Convex for subscription status

	w.WriteHeader(http.StatusNotImplemented)
}

// HandleWebhook processes Stripe webhook events
func (s *Service) HandleWebhook(w http.ResponseWriter, r *http.Request) {
	const MaxBodyBytes = int64(65536)
	r.Body = http.MaxBytesReader(w, r.Body, MaxBodyBytes)
	payload, err := io.ReadAll(r.Body)
	if err != nil {
		log.Printf("Error reading request body: %v", err)
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}

	// Verify webhook signature
	event, err := webhook.ConstructEvent(payload, r.Header.Get("Stripe-Signature"), s.webhookSecret)
	if err != nil {
		log.Printf("Webhook signature verification failed: %v", err)
		w.WriteHeader(http.StatusBadRequest)
		return
	}

	// Handle the event
	switch event.Type {
	case "checkout.session.completed":
		var sess stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &sess); err != nil {
			log.Printf("Error parsing webhook JSON: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		s.handleCheckoutCompleted(&sess)

	case "customer.subscription.created":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			log.Printf("Error parsing webhook JSON: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		s.handleSubscriptionCreated(&sub)

	case "customer.subscription.updated":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			log.Printf("Error parsing webhook JSON: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		s.handleSubscriptionUpdated(&sub)

	case "customer.subscription.deleted":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			log.Printf("Error parsing webhook JSON: %v", err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		s.handleSubscriptionDeleted(&sub)

	default:
		log.Printf("Unhandled event type: %s", event.Type)
	}

	w.WriteHeader(http.StatusOK)
}

// Webhook handlers

func (s *Service) handleCheckoutCompleted(sess *stripe.CheckoutSession) {
	log.Printf("Checkout completed for customer: %s", sess.Customer.ID)
	// TODO: Update Convex user with Stripe customer ID
	// TODO: Call Convex mutation to update buyer subscription status
}

func (s *Service) handleSubscriptionCreated(sub *stripe.Subscription) {
	log.Printf("Subscription created: %s", sub.ID)
	// TODO: Update Convex with subscription details
	// TODO: Call users.updateBuyerSubscription mutation
}

func (s *Service) handleSubscriptionUpdated(sub *stripe.Subscription) {
	log.Printf("Subscription updated: %s (status: %s)", sub.ID, sub.Status)
	// TODO: Update Convex subscription status
	// TODO: Map Stripe status to Convex status (active, past_due, canceled, etc.)
}

func (s *Service) handleSubscriptionDeleted(sub *stripe.Subscription) {
	log.Printf("Subscription deleted: %s", sub.ID)
	// TODO: Update Convex subscription status to "canceled"
}
