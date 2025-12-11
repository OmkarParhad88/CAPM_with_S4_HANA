const cds = require('@sap/cds')

class ProcessorService extends cds.ApplicationService {
  /** Registering custom event handlers */
  async init() {
    this.before("UPDATE", "Incidents", (req) => this.onUpdate(req));
    this.before("CREATE", "Incidents", (req) => this.changeUrgencyDueToSubject(req.data));
    this.on('READ', 'Customers', (req) => this.onCustomerRead(req));

    return super.init();
  }

  changeUrgencyDueToSubject(data) {
    let urgent = data.title?.match(/urgent/i)
    if (urgent) data.urgency_code = 'H'
  }

  /** Custom Validation */
  async onUpdate(req) {
    let closed = await SELECT.one(1).from(req.subject).where`status.code = 'C'`
    if (closed) req.reject`Can't modify a closed incident!`
  }

  async onCustomerRead(req) {
    console.log('>> delegating to S4 service...', req.query);
    let { limit, one } = req.query.SELECT
    if (!limit) limit = { rows: { val: 55 }, offset: { val: 0 } } //default limit to 55 rows

    const { BusinessPartner } = this.remoteService.entities;
    const query = SELECT.from(BusinessPartner, bp => {
      bp('*');
      bp.addresses(address => {
        address('email');
        address.email(emails => {
          emails('email');
        });
      });
    }).limit(limit)

    if (one) {
      // support for single entity read
      query.where({ ID: req.data.ID });
    }
    // Expands are required as the runtime does not support path expressions for remote services
    let result = await this.S4bupa.run(query);

    result = result.map((bp) => ({
      ID: bp.ID,
      name: bp.name,
      email: (bp.addresses[0]?.email[0]?.email || ''),
      firstName: bp.firstName,
      lastName: bp.lastName,
    }));

    // Explicitly set $count so the values show up in the value help in the UI
    result.$count = 1000;
    console.log("after result", result);
    return result;
  }
}
module.exports = { ProcessorService }
