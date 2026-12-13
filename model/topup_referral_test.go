package model

import (
	"os"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestCreditTopUpQuotaAwardsConfiguredReferralPercentage(t *testing.T) {
	for _, dialect := range []struct{ name, env string }{
		{"sqlite", ""},
		{"mysql", "TEST_MYSQL_DSN"},
		{"postgres", "TEST_POSTGRES_DSN"},
	} {
		t.Run(dialect.name, func(t *testing.T) {
			var dialector gorm.Dialector
			switch dialect.name {
			case "sqlite":
				dialector = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv(dialect.env)
				if dsn == "" {
					t.Skip("set " + dialect.env + " to run this database")
				}
				dialector = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv(dialect.env)
				if dsn == "" {
					t.Skip("set " + dialect.env + " to run this database")
				}
				dialector = postgres.Open(dsn)
			}

			db, err := gorm.Open(dialector, &gorm.Config{})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			sqlDB.SetMaxOpenConns(1)

			previousDB, previousType, previousPercentage := DB, common.MainDatabaseType(), common.InvitationRewardPercentage
			paymentSetting := operation_setting.GetPaymentSetting()
			previousConfirmed, previousTermsVersion := paymentSetting.ComplianceConfirmed, paymentSetting.ComplianceTermsVersion
			DB = db
			common.SetMainDatabaseType(common.DatabaseType(dialect.name))
			common.InvitationRewardPercentage = 12.5
			paymentSetting.ComplianceConfirmed = true
			paymentSetting.ComplianceTermsVersion = operation_setting.CurrentComplianceTermsVersion
			t.Cleanup(func() {
				require.NoError(t, db.Migrator().DropTable(&User{}))
				DB = previousDB
				common.SetMainDatabaseType(previousType)
				common.InvitationRewardPercentage = previousPercentage
				paymentSetting.ComplianceConfirmed = previousConfirmed
				paymentSetting.ComplianceTermsVersion = previousTermsVersion
				require.NoError(t, sqlDB.Close())
			})
			require.NoError(t, db.AutoMigrate(&User{}))

			inviter := User{Username: "referral-inviter", AffCode: "referral-inviter", AffQuota: 20, AffHistoryQuota: 40}
			require.NoError(t, db.Create(&inviter).Error)
			invitee := User{Username: "referral-invitee", AffCode: "referral-invitee", InviterId: inviter.Id}
			require.NoError(t, db.Create(&invitee).Error)

			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, invitee.Id, 1001, nil)
			}))

			var got User
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, 145, got.AffQuota)
			assert.Equal(t, 165, got.AffHistoryQuota)

			inviteeWithoutCompliance := User{Username: "referral-no-compliance", AffCode: "referral-no-compliance", InviterId: inviter.Id}
			require.NoError(t, db.Create(&inviteeWithoutCompliance).Error)
			paymentSetting.ComplianceConfirmed = false
			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, inviteeWithoutCompliance.Id, 1001, nil)
			}))
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, 145, got.AffQuota)
			assert.Equal(t, 165, got.AffHistoryQuota)

			paymentSetting.ComplianceConfirmed = true
			require.NoError(t, db.Model(&User{}).Where("id = ?", inviter.Id).Updates(map[string]any{
				"aff_quota":   common.MaxQuota - 10,
				"aff_history": 100,
			}).Error)
			inviteeNearLimit := User{Username: "referral-near-limit", AffCode: "referral-near-limit", InviterId: inviter.Id}
			require.NoError(t, db.Create(&inviteeNearLimit).Error)
			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, inviteeNearLimit.Id, 1001, nil)
			}))
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, common.MaxQuota-10, got.AffQuota)
			assert.Equal(t, 100, got.AffHistoryQuota)
		})
	}
}
