// Remembers everything a test created on the shared server and removes it afterwards.
// Order of cleanup matters (course assignment README, "Cleanup"):
//   1. cancel the test's orders that are still "placed" -> their books go back into stock
//   2. delete the test's books -> they also disappear from every cart
// Customers and orders cannot be deleted through the API, so every test uses its own unique
// customer and leaves those records to the server reset.
import type { BooksApi } from '../../api/BooksApi';
import type { OrdersApi } from '../../api/OrdersApi';

interface TrackedOrder {
	id: number;
	/** Client of the customer who owns the order (customers can only cancel their own orders). */
	orders: OrdersApi;
}

export class TestDataRegistry {
	private readonly bookIds = new Set<number>();
	private readonly trackedOrders = new Map<number, TrackedOrder>();

	trackBook(id: number): void {
		this.bookIds.add(id);
	}

	trackOrder(id: number, orders: OrdersApi): void {
		this.trackedOrders.set(id, { id, orders });
	}

	/** Runs after every test. Collects unexpected answers and reports them together. */
	async cleanUp(adminBooks: BooksApi): Promise<void> {
		const problems: string[] = [];

		for (const { id, orders } of this.trackedOrders.values()) {
			const response = await orders.cancel(id);
			// 200 cancelled now, 409 already cancelled by the test, 401 the owner logged out.
			if (![200, 401, 404, 409].includes(response.status())) {
				problems.push(`cancel order ${id}: ${response.status()} ${await response.text()}`);
			}
		}

		for (const id of this.bookIds) {
			const response = await adminBooks.remove(id);
			// 204 deleted now, 404 already deleted by the test.
			if (![204, 404].includes(response.status())) {
				problems.push(`delete book ${id}: ${response.status()} ${await response.text()}`);
			}
		}

		this.trackedOrders.clear();
		this.bookIds.clear();
		if (problems.length) throw new Error(`Test data cleanup failed:\n${problems.join('\n')}`);
	}
}
